import React, { useState, useEffect } from "react";
import { useRecoilState, useRecoilValue } from "recoil";
import { useRouter } from "next/router";
import { v4 as uuidv4 } from "uuid";
import axios from "axios";
import { toast } from "react-toastify";
import { authModalState } from "@/atoms/authModalAtom";
import { userAtom } from "@/atoms/userAtom";
import { X, ArrowRight, Loader2 } from "lucide-react";
// --- (NEW) Import Firestore functions
import { doc, setDoc } from "firebase/firestore";
import { firestore } from "@/Firebase/firebase";
import { useAuthState } from "react-firebase-hooks/auth";
import { auth } from "@/Firebase/firebase";

type ConnectModalProps = {};

const ConnectModal: React.FC<ConnectModalProps> = () => {
  const [modalState, setModalState] = useRecoilState(authModalState);
  const [currentUser] = useAuthState(auth);
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [userName, setUserName] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomId, setRoomId] = useState("");
  const [friendEmail, setFriendEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const isConnectView = modalState.open && modalState.view === "connect";

  useEffect(() => {
    if (isConnectView) {
      if (currentUser) {
        setUserName(currentUser.displayName || "");
      }
      setStep(1);
      setLoading(false);
      setFriendEmail("");
      setRoomId("");
      setRoomName("");
    }
  }, [isConnectView, currentUser]);

  const handleClose = () => {
    setModalState((prev) => ({ ...prev, open: false }));
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName) {
      toast.error("Your name is required.");
      return;
    }
    const newRoomId = roomId.trim() === "" ? uuidv4().split("-")[0] : roomId;
    setRoomId(newRoomId);
    setStep(2);
  };

  const handleSendInviteAndJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendEmail || !currentUser) {
      toast.error("Please enter your friend's email.");
      return;
    }
    setLoading(true);
    console.log("--- DEBUGGING CONNECT MODAL ---");
    console.log("Current User:", currentUser.uid);
    console.log("Target Room ID:", roomId);

    try {
      // --- (NEW) CREATE THE ROOM IN FIRESTORE ---
      // This is the fix for the permission error
      const roomDocRef = doc(firestore, "rooms", roomId);
      await setDoc(roomDocRef, {
        roomId: roomId,
        hostUid: currentUser.uid, // Mark the host
        code: "# Welcome to your collaborative session!\n# Start coding in Python.",
        language: "python",
        createdAt: new Date(),
        participants: [currentUser.uid], // Add host as first participant
      });
      console.log("Attempting to send email via axios...");
      // --- 2. Send the email ---
      const roomUrl = `${window.location.origin}/live/${roomId}`;
      await axios.post("/api/send-invite", {
        email: friendEmail,
        url: roomUrl,
      });
      // --- NEW LOG ---
      console.log("Axios post SUCCESSFUL.");

      toast.success(`Invite sent to ${friendEmail}!`);
      setLoading(false);
      handleClose();

      setTimeout(() => {
        router.push(roomUrl);
      }, 1000);
    } catch (error: any) {
      console.error("--- CRITICAL FAILURE in handleSendInviteAndJoin ---");
      console.error("The error object is:", error); // <-- THIS IS THE ERROR
      console.error("Failed to create room or send invite:", error);
      toast.error(error.response?.data?.error || "Failed to create session.");
      setLoading(false);
    }
  };

  // Only render if the state is correct
  if (!isConnectView) return null;

  return (
    // Backdrop
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-md p-8 bg-slate-900 border-t-4 border-indigo-500 rounded-xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white"
        >
          <X size={24} />
        </button>

        {/* ----- STEP 1: Create Room ----- */}
        {step === 1 && (
          <form onSubmit={handleCreateRoom}>
            <h2 className="text-2xl font-bold text-center text-white mb-2">
              Start a Live Session
            </h2>
            <p className="text-center text-slate-400 mb-6 text-sm">
              Create a room to start a live coding session.
            </p>
            <div className="flex flex-col gap-4">
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Your Name"
                className="w-full px-4 py-3 rounded-lg bg-slate-800 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Room Name (e.g., Project Alpha)"
                className="w-full px-4 py-3 rounded-lg bg-slate-800 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="text"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="Create a Unique Room ID (or leave blank)"
                className="w-full px-4 py-3 rounded-lg bg-slate-800 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                className="w-full px-4 py-3 mt-2 rounded-lg text-white font-semibold transition-all bg-indigo-600 hover:bg-indigo-700 flex items-center justify-center"
              >
                Next <ArrowRight className="ml-2" size={18} />
              </button>
            </div>
          </form>
        )}

        {/* ----- STEP 2: Send Invite ----- */}
        {step === 2 && (
          <form onSubmit={handleSendInviteAndJoin}>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-sm text-indigo-400 hover:underline mb-2"
            >
              &larr; Back
            </button>
            <h2 className="text-2xl font-bold text-center text-white mb-2">
              Start a Live Session
            </h2>
            <p className="text-center text-slate-400 mb-6 text-sm">
              Enter your friend's email to send them an invitation link.
            </p>
            <div className="flex flex-col gap-4">
              <input
                type="email"
                value={friendEmail}
                onChange={(e) => setFriendEmail(e.target.value)}
                placeholder="Enter friend's email"
                className="w-full px-4 py-3 rounded-lg bg-slate-800 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className={`w-full px-4 py-3 mt-2 rounded-lg text-white font-semibold transition-all ${
                  loading
                    ? "bg-green-400 cursor-not-allowed"
                    : "bg-green-600 hover:bg-green-700"
                }`}
              >
                {loading ? (
                  <Loader2 className="animate-spin mx-auto" />
                ) : (
                  "Send Invite & Create Session"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default ConnectModal;
