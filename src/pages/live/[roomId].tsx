// src/pages/live/[roomId].tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Split from 'react-split';
import CollaborativeEditor from '@/components/Workspace/CollaborativeEditor';
import { firestore, auth } from '@/Firebase/firebase';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  arrayUnion,
  collection,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { useAuthState } from 'react-firebase-hooks/auth';
import { Play, Users, MessageSquare, Code, Loader2, X, Send } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Socket } from 'socket.io-client';

// Types
interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  uid?: string;
  createdAt?: any;
}

interface Participant {
  uid: string;
  displayName?: string;
  // additional flags can be added (online, isHost)
}

const LiveCodingPage: React.FC = () => {
  const router = useRouter();
  const { roomId } = router.query as { roomId?: string };
  const [user, loading, error] = useAuthState(auth);

  // Join modal state (Option B)
  const [joinName, setJoinName] = useState<string>('');
  const [isJoining, setIsJoining] = useState<boolean>(true);

  // Editor & UI state
  const [code, setCode] = useState<string>('# Welcome to your collaborative session!\n# Start coding in Python.');
  const [language, setLanguage] = useState<string>('python');
  const [rightPaneView, setRightPaneView] = useState<'participants' | 'chat'>('participants');

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState<string>('');
  const messageIdsRef = useRef<Set<string>>(new Set()); // dedupe incoming messages

  // Participants
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [isHost, setIsHost] = useState<boolean>(false);

  // Socket
  const socketRef = useRef<Socket | null>(null);

  // Debounce timer for saving code
  const saveCodeTimer = useRef<number | null>(null);

  // Firestore messages collection ref (stored as runtime)
  const messagesColPathRef = useRef<ReturnType<typeof collection> | null>(null);

  // safe logger
  const log = (...args: any[]) => console.log('[live]', ...args);

  // ===== Helper: ensure message dedupe and state set =====
  const pushMessageIfNew = useCallback((m: ChatMessage) => {
    if (!m || !m.id) return;
    if (messageIdsRef.current.has(m.id)) return;
    messageIdsRef.current.add(m.id);
    setMessages((prev) => [...prev, m]);
  }, []);

  // ===== 0. Pre-fill joinName if user has displayName =====
  useEffect(() => {
    if (user?.displayName) {
      setJoinName(user.displayName);
    }
  }, [user]);

  // ===== 1. Socket + Firestore initialization AFTER join (isJoining=false) =====
  useEffect(() => {
    if (loading) return;
    if (!user) {
      // If not authenticated, redirect to login (or you could allow anonymous)
      router.push('/auth?modal=login');
      return;
    }
    if (!roomId) return;
    if (isJoining) return; // wait until user supplies joinName

    // Prevent duplicate socket creation
    if (socketRef.current) {
      log('Socket already initialized, skipping init. id=', socketRef.current.id);
      return;
    }

    let unsubMessages: (() => void) | null = null;
    let unsubParticipantsSocket = false;

    (async () => {
      try {
        // 1) Load room doc (code, language, hostUid)
        const roomDocRef = doc(firestore, 'rooms', roomId as string);
        const roomSnap = await getDoc(roomDocRef);

        if (roomSnap.exists()) {
          const data = roomSnap.data() as any;
          if (data.code) setCode(data.code);
          if (data.language) setLanguage(data.language);
          setIsHost(data.hostUid === user.uid);
        } else {
          // If room doesn't exist, create it with this user as host
          try {
            await setDoc(roomDocRef, {
              roomId,
              code,
              language,
              createdAt: serverTimestamp(),
              participants: [user.uid],
              hostUid: user.uid,
            });
            setIsHost(true);
            log('Room created in Firestore by', user.uid);
          } catch (e) {
            console.error('Failed to create room doc', e);
          }
        }

        // 2) Setup Firestore messages realtime listener (rooms/{roomId}/messages)
        const msgsCol = collection(firestore, 'rooms', roomId as string, 'messages');
        messagesColPathRef.current = msgsCol;

        const q = query(msgsCol, orderBy('createdAt', 'asc'));
        unsubMessages = onSnapshot(q, (snapshot) => {
          // Replace messages from snapshot (dedupe via ids)
          const loaded: ChatMessage[] = [];
          const localIds = new Set<string>();
          snapshot.forEach((d) => {
            const data = d.data() as any;
            const msg: ChatMessage = {
              id: d.id,
              sender: data.sender,
              text: data.text,
              uid: data.uid,
              createdAt: data.createdAt,
            };
            if (!localIds.has(msg.id)) {
              localIds.add(msg.id);
              loaded.push(msg);
            }
          });
          // reset dedupe set and set new
          messageIdsRef.current = new Set<string>(loaded.map((m) => m.id));
          setMessages(loaded);
        });

        // 3) Connect socket.io client (dynamic import)
        const socketClient = await import('socket.io-client');
        const origin =
          typeof window !== 'undefined' && window.location && window.location.origin
            ? window.location.origin
            : 'http://localhost:3000';

        const socket: Socket = socketClient.io(origin, {
          transports: ['websocket', 'polling'],
          autoConnect: true,
        }) as any;

        socketRef.current = socket;

        // Remove any previous listeners (safety)
        socket.off('connect');
        socket.off('disconnect');
        socket.off('receive-message');
        socket.off('code-sync');
        socket.off('update-user-list');

        // Connection logs + join when connected
        socket.on('connect', () => {
          log('socket connected', socket.id);
          // Join with a payload including displayName
          const payload = { uid: user.uid, displayName: joinName || user.displayName || 'Anonymous' };
          socket.emit('join-room', roomId, payload);
          log('emitted join-room', roomId, payload);

          // also ask server to update room participants in Firestore (client-side)
          // Add this UID to participants array (safe idempotent)
          (async () => {
            try {
              const r = doc(firestore, 'rooms', roomId as string);
              await updateDoc(r, { participants: arrayUnion(user.uid) });
            } catch (e) {
              // ignore permissions errors if any
              console.warn('Could not update participants in Firestore', e);
            }
          })();
        });

        socket.on('connect_error', (err: any) => {
          console.error('socket connect_error', err && err.message ? err.message : err);
        });

        socket.on('disconnect', (reason: any) => {
          log('socket disconnected', reason);
        });

        // Receive server broadcasted chat messages (dedupe via id)
        socket.on('receive-message', (message: ChatMessage) => {
          try {
            if (!message || !message.id) return;
            if (messageIdsRef.current.has(message.id)) {
              // already present (likely from Firestore snapshot) -> ignore
              return;
            }
            messageIdsRef.current.add(message.id);
            setMessages((prev) => [...prev, message]);
          } catch (e) {
            console.error('receive-message handler failed', e);
          }
        });

        // Code sync from other users
        socket.on('code-sync', (newCode: string) => {
          setCode(newCode);
        });

        // Participant list updates (server sends user objects)
        socket.on('update-user-list', (userList: Participant[]) => {
          setParticipants(userList || []);
        });

        // Mark that socket/participants setup completed
        unsubParticipantsSocket = true;
      } catch (e) {
        console.error('Initialization error', e);
      }
    })();

    // cleanup
    return () => {
      try {
        if (unsubMessages) unsubMessages();
      } catch {}
      try {
        const s = socketRef.current;
        if (s) {
          s.disconnect();
          socketRef.current = null;
          log('socket disconnected on cleanup');
        }
      } catch (e) {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, user, loading, isJoining, joinName]); // include joinName so server sees chosen name

  // ===== Handle code changes: emit + persist (debounced) =====
  const handleCodeChange = (newCode: string) => {
    setCode(newCode);

    // Emit to socket
    const s = socketRef.current;
    if (s && s.connected && roomId) {
      s.emit('code-change', roomId, newCode);
    }

    // Debounce save to Firestore
    if (saveCodeTimer.current) {
      window.clearTimeout(saveCodeTimer.current);
    }
    saveCodeTimer.current = window.setTimeout(async () => {
      try {
        const roomDocRef = doc(firestore, 'rooms', roomId as string);
        await updateDoc(roomDocRef, { code: newCode, language });
        log('Saved code to Firestore');
      } catch (e) {
        console.error('Failed to save code to Firestore', e);
      }
    }, 800);
  };

  // ===== Send chat message: persist to Firestore (source of truth) and emit =====
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newMessage.trim() || !user || !roomId) return;

    const msgId = `${user.uid}-${Date.now()}`;
    const payload: ChatMessage = {
      id: msgId,
      sender: joinName || user.displayName || 'Anonymous',
      text: newMessage.trim(),
      uid: user.uid,
    };

    try {
      // Persist to Firestore under rooms/{roomId}/messages/{msgId}
      const msgDocRef = doc(firestore, 'rooms', roomId as string, 'messages', msgId);
      await setDoc(msgDocRef, {
        sender: payload.sender,
        text: payload.text,
        uid: payload.uid,
        createdAt: serverTimestamp(),
      });

      // Emit to socket to notify other clients faster (they'll also get Firestore update)
      const s = socketRef.current;
      if (s && s.connected) {
        s.emit('send-message', roomId, payload);
      } else {
        log('socket not connected - message persisted only');
      }
    } catch (e) {
      console.error('Failed to persist message', e);
    } finally {
      setNewMessage('');
    }
  };

  // ===== Leave behavior =====
  const [showGoodbye, setShowGoodbye] = useState(false);
  const handleLeave = async () => {
    try {
      // Optionally remove participant from Firestore participants array (requires rules)
      try {
        const roomDocRef = doc(firestore, 'rooms', roomId as string);
        // If you have server-side logic to remove, prefer that. Here we attempt a best-effort remove is not atomic without reading list.
      } catch (e) {
        // ignore
      }
    } catch (e) {
      console.error('Leave cleanup failed', e);
    } finally {
      if (isHost) {
        router.push('/problems'); // host redirect
      } else {
        setShowGoodbye(true);
        setTimeout(() => {
          // redirect to origin (email link origin) — here we use '/'
          router.push('/');
        }, 2200);
      }
    }
  };

  // ===== UI: Join modal before joining =====
  if (isJoining) {
    return (
      <div className="h-screen bg-slate-900 text-white flex items-center justify-center">
        <div className="bg-slate-800 p-8 rounded-xl shadow-xl w-96 border border-slate-700">
          <h2 className="text-2xl font-bold mb-4 text-center">Enter Your Name</h2>

          <input
            type="text"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            placeholder="Your name..."
            className="w-full px-4 py-3 rounded-lg bg-slate-700 border border-slate-600 mb-4"
          />

          <div className="flex space-x-2">
            <button
              onClick={() => {
                if (!joinName.trim()) return;
                setIsJoining(false);
              }}
              className="flex-1 w-full bg-indigo-600 hover:bg-indigo-500 py-3 rounded-lg font-semibold"
            >
              Join Session
            </button>
            <button
              onClick={() => router.push('/problems')}
              className="flex-0 px-4 py-3 rounded-lg border border-slate-700"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Loading & error states
  if (loading) {
    return (
      <div className="h-screen bg-slate-900 text-white flex flex-col justify-center items-center">
        <Loader2 className="animate-spin h-12 w-12 text-indigo-500" />
        <p className="mt-4 text-lg">Loading session...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-screen bg-slate-900 text-white flex flex-col justify-center items-center">
        <X className="h-12 w-12 text-red-500" />
        <p className="mt-4 text-lg">Error loading user: {error.message}</p>
        <button onClick={() => router.push('/auth')} className="mt-4 px-4 py-2 bg-indigo-600 rounded-lg">Go to Login</button>
      </div>
    );
  }

  // Goodbye modal for participants
  if (showGoodbye) {
    return (
      <div className="h-screen bg-slate-900 text-white flex flex-col justify-center items-center">
        <div className="bg-slate-800 p-10 rounded-xl shadow-xl text-center">
          <h2 className="text-2xl font-bold mb-3">Thank You! 🎉</h2>
          <p className="text-slate-300">You have left the session.</p>
        </div>
      </div>
    );
  }

  // ===== Main UI =====
  return (
    <div className="h-screen bg-slate-900 text-white flex flex-col">
      {/* Header */}
      <header className="flex-shrink-0 bg-slate-800/50 border-b border-slate-700 px-4 py-2 flex justify-between items-center">
        <div className="flex items-center space-x-2">
          <Code className="h-7 w-7 text-indigo-500" />
          <span className="text-xl font-bold">Live Session: {roomId}</span>
        </div>
        <div className="flex items-center space-x-4">
          <div className="flex items-center -space-x-2">
            {participants.slice(0, 3).map((p) => (
              <div key={p.uid} title={p.displayName || 'User'} className="h-8 w-8 rounded-full bg-indigo-500 flex items-center justify-center text-xs font-bold border-2 border-slate-800">
                {p.displayName?.charAt(0).toUpperCase() || 'A'}
              </div>
            ))}
            {participants.length > 3 && (
              <div className="h-8 w-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold border-2 border-slate-800">
                +{participants.length - 3}
              </div>
            )}
          </div>

          <div className="flex items-center space-x-2">
            <button onClick={handleLeave} className="bg-red-600 hover:bg-red-500 text-white font-semibold py-2 px-3 rounded-lg transition-colors flex items-center space-x-2">
              <X size={16} />
              <span>Leave</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow flex overflow-hidden">
        <Split className="split h-full w-full" sizes={[65, 35]} minSize={300} gutterSize={8}>
          {/* Left: Editor */}
          <div className="h-full overflow-hidden">
            <CollaborativeEditor value={code} onChange={handleCodeChange} language={language} />
          </div>

          {/* Right: Participants & Chat */}
          <div className="h-full flex flex-col bg-slate-800">
            <div className="flex-shrink-0 flex border-b border-slate-700">
              <button onClick={() => setRightPaneView('participants')} className={`flex-1 p-3 text-sm font-semibold flex items-center justify-center space-x-2 ${rightPaneView === 'participants' ? 'bg-slate-900 text-white' : 'text-slate-400 hover:bg-slate-700'}`}>
                <Users size={16} />
                <span>Participants ({participants.length})</span>
              </button>
              <button onClick={() => setRightPaneView('chat')} className={`flex-1 p-3 text-sm font-semibold flex items-center justify-center space-x-2 ${rightPaneView === 'chat' ? 'bg-slate-900 text-white' : 'text-slate-400 hover:bg-slate-700'}`}>
                <MessageSquare size={16} />
                <span>Chat</span>
              </button>
            </div>

            {rightPaneView === 'participants' ? (
              <div className="flex-grow p-4 overflow-y-auto">
                <h3 className="text-white font-semibold mb-3">Participants</h3>
                <ul className="space-y-2">
                  {participants.map((p) => (
                    <li key={p.uid} className="flex items-center space-x-2 text-slate-300">
                      <div className="h-6 w-6 rounded-full bg-indigo-500 flex items-center justify-center text-xs font-bold">{p.displayName?.charAt(0).toUpperCase() || 'A'}</div>
                      <span>{p.displayName || 'Anonymous User'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex-grow flex flex-col overflow-hidden">
                <div className="flex-grow p-4 space-y-3 overflow-y-auto">
                  {messages.length === 0 ? (
                    <div className="text-slate-400 italic text-sm">No messages yet — say hi 👋</div>
                  ) : (
                    messages.map((msg) => (
                      <div key={msg.id} className={msg.sender === 'System' ? 'text-center' : ''}>
                        {msg.sender === 'System' ? (
                          <span className="text-xs text-slate-400 italic">{msg.text}</span>
                        ) : (
                          <div>
                            <span className="text-xs font-semibold text-indigo-300">{msg.sender}</span>
                            <p className="text-sm text-slate-100 bg-slate-700 p-2 rounded-lg inline-block">{msg.text}</p>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="p-4 flex-shrink-0 flex space-x-2 bg-slate-900 border-t border-slate-700">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-grow bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button type="submit" className="bg-indigo-600 hover:bg-indigo-500 rounded-lg p-2.5">
                    <Send size={18} />
                  </button>
                </form>
              </div>
            )}
          </div>
        </Split>
      </main>
    </div>
  );
};

export default LiveCodingPage;
