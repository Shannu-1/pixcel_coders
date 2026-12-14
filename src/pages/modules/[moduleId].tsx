import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { moduleData, Module, Chapter } from '@/MockModules/content'; // Import our new data
import Head from 'next/head';
import { ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import dynamic from 'next/dynamic';
import { toast } from 'react-toastify';
import Link from 'next/link';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth } from '@/Firebase/firebase';
import { Loader2 } from 'lucide-react';

// Dynamically import the Monaco Editor to avoid CSS/build errors
// This is the same editor you use in your Debugger
const Editor = dynamic(() => import('@monaco-editor/react'), { 
  ssr: false,
  loading: () => (
    <div className="w-full h-32 bg-slate-800 rounded-lg flex items-center justify-center">
      <Loader2 className="animate-spin text-slate-400" />
    </div>
  )
});

const ModulePage: React.FC = () => {
  const router = useRouter();
  const { moduleId } = router.query;
  const [user, loading] = useAuthState(auth);

  const [module, setModule] = useState<Module | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);

  // When the page loads, find the correct module and select the first chapter
  useEffect(() => {
    if (moduleId) {
      const currentModule = moduleData.get(moduleId as string);
      if (currentModule) {
        setModule(currentModule);
        setSelectedChapter(currentModule.chapters[0]); // Select first chapter by default
      } else {
        // Handle module not found (e.g., if user types a bad URL)
        router.push('/Dashboard'); 
      }
    }
  }, [moduleId, router]);

  // This component will render our dynamic content blocks
  const renderContent = () => {
    if (!selectedChapter) return null;

    return selectedChapter.content.map((block, index) => {
      switch (block.type) {
        case 'heading':
          return <h2 key={index} className="text-3xl font-bold text-white mt-8 mb-4">{block.content}</h2>;
        case 'paragraph':
          return <p key={index} className="text-slate-300 text-base leading-relaxed mb-4" dangerouslySetInnerHTML={{ __html: block.content }} />;
        case 'image':
          return <img key={index} src={block.content} alt="Module illustration" className="my-6 rounded-lg shadow-lg" />;
        case 'insight':
          // This is the "Key Insight" block from your screenshot
          return (
            <div key={index} className="bg-slate-800 border-l-4 border-indigo-500 p-4 rounded-r-lg my-6">
              <p className="text-indigo-200 font-medium">Key Insight</p>
              <p className="text-slate-300">{block.content}</p>
            </div>
          );
        case 'code':
          // This is the code block from your screenshot
          
          // --- (NEW) Calculate height based on lines ---
          const lines = block.content.split('\n').length;
          const height = Math.max(lines * 22, 100); // 22px per line, min 100px
          // --- (END NEW) ---
          
          return (
            <div key={index} className="my-6 relative">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(block.content);
                  toast.success('Code copied to clipboard!');
                }}
                className="absolute top-2 right-2 p-1.5 bg-slate-700 rounded-lg text-slate-300 hover:bg-slate-600 transition-colors z-10"
              >
                <Copy size={16} />
              </button>
              <Editor
                // --- (MODIFIED) Use dynamic height ---
                height={`${height}px`}
                language="python" // Assuming python, you can make this dynamic too
                value={block.content}
                theme="vs-dark"
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                  automaticLayout: true,
                  fontSize: 14,
                  contextmenu: false, // Disable right-click menu
                }}
                className="rounded-lg overflow-hidden border border-slate-700"
              />
            </div>
          );
        default:
          return null;
      }
    });
  };

  // Show a loading screen while auth or module is being found
  if (loading || !user || !module || !selectedChapter) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <Loader2 className="animate-spin h-12 w-12 text-indigo-500" />
      </div>
    );
  }

  // Find current chapter index for next/prev buttons
  const currentChapterIndex = module.chapters.findIndex(c => c.id === selectedChapter.id);

  const goToNext = () => {
    if (currentChapterIndex < module.chapters.length - 1) {
      setSelectedChapter(module.chapters[currentChapterIndex + 1]);
      window.scrollTo(0, 0); // Scroll to top
    }
    // Optionally: Add logic here to mark chapter as complete
  };

  const goToPrev = () => {
    if (currentChapterIndex > 0) {
      setSelectedChapter(module.chapters[currentChapterIndex - 1]);
      window.scrollTo(0, 0); // Scroll to top
    }
  };


  return (
    <>
      <Head>
        <title>{selectedChapter.title.split('. ')[1]} | {module.title}</title>
      </Head>
      
      {/* Top Header Bar (from your screenshot) */}
      <header className="sticky top-0 z-30 w-full h-16 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-6">
        <Link href="/Dashboard" className="text-slate-300 hover:text-white transition-colors">
          &larr; Back to Dashboard
        </Link>
        <div className="text-white font-semibold">
          {module.title} / {selectedChapter.title.split('. ')[1]}
        </div>
        <div className="text-white">
          {/* User Profile Area (from your screenshot) */}
          <img 
            src={user.photoURL || `https://placehold.co/32x32/5B21B6/FFFFFF?text=${user.email ? user.email[0].toUpperCase() : 'U'}`} 
            alt="User profile" 
            className="w-8 h-8 rounded-full"
          />
        </div>
      </header>

      <div className="flex">
        {/* Left Sidebar: Table of Contents (from your screenshot) */}
        <aside className="sticky top-16 h-[calc(100vh-4rem)] w-64 bg-slate-900 border-r border-slate-800 p-6 flex-shrink-0 overflow-y-auto">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Table of Contents</h2>
          <nav>
            <ul className="space-y-2">
              {module.chapters.map((chapter) => (
                <li key={chapter.id}>
                  <button
                    onClick={() => setSelectedChapter(chapter)}
                    className={`w-full text-left text-sm px-3 py-2 rounded-md transition-colors ${
                      selectedChapter.id === chapter.id
                        ? 'bg-indigo-600 text-white font-semibold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {chapter.title}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* Main Content Area (from your screenshot) */}
        <main className="flex-grow p-8 md:p-12 lg:p-16 bg-gray-900 overflow-y-auto h-[calc(100vh-4rem)]">
          <div className="max-w-3xl mx-auto">
            
            {/* Breadcrumbs */}
            <div className="text-sm text-indigo-400 font-medium mb-2">
              <Link href="/dashboard"><span className="hover:underline">Courses</span></Link>
              <span className="mx-2">/</span>
              <span className="text-slate-400">{module.title}</span>
            </div>
            
            <h1 className="text-4xl font-bold text-white mb-2">{selectedChapter.title.split('. ').slice(1).join('. ')}</h1>
            <p className="text-slate-400 mb-6">Understand the fundamentals of {module.title}, their types, and common operations.</p>
            
            {/* Progress Bar (from your screenshot) */}
            <div className="w-full bg-slate-700 rounded-full h-2.5 mb-8">
              <div className="bg-indigo-600 h-2.5 rounded-full" style={{ width: `${((currentChapterIndex + 1) / module.chapters.length) * 100}%` }}></div>
            </div>

            {/* Dynamic Content */}
            {renderContent()}

            {/* Navigation Buttons (from your screenshot) */}
            <div className="mt-12 pt-6 border-t border-slate-800 flex justify-between items-center">
              <button
                onClick={goToPrev}
                disabled={currentChapterIndex === 0}
                className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft size={18} />
                <span>Previous</span>
              </button>
              
              <button
                onClick={goToNext}
                disabled={currentChapterIndex === module.chapters.length - 1}
                className="flex items-center space-x-2 px-6 py-2 rounded-lg bg-green-600 text-white font-semibold hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Mark as Complete & Next</span>
                <ChevronRight size={18} />
              </button>
            </div>
            
          </div>
        </main>
      </div>
    </>
  );
};

export default ModulePage;