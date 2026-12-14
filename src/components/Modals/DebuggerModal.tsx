import React, { useState, useEffect, useRef } from 'react';
import { useRecoilState } from 'recoil';
import Split from 'react-split';
import { Loader2, X, Play, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import dynamic from 'next/dynamic'; // Import 'dynamic' from Next.js

// --- THIS IS THE FIX ---
// Dynamically import the Editor and disable Server-Side Rendering (SSR)
// This prevents Next.js from trying to build its CSS on the server
const Editor = dynamic(() => import('@monaco-editor/react'), { ssr: false });
// We can safely import the *types*
import type { OnMount } from '@monaco-editor/react';
// We remove the problematic 'import type * as monaco'
import type * as monaco from 'monaco-editor';
// --- END FIX ---

import { authModalState } from '../../atoms/authModalAtom'; // Use relative path

// This declares the global 'loadPyodide' function loaded from the <Script>
declare global {
  interface Window {
    loadPyodide: (options: { indexURL: string }) => Promise<any>;
  }
}

// Define the structure of a single step in the trace
interface TraceStep {
  line: number;
  function: string;
  variables: Record<string, any>;
  call_stack: string[];
  error?: string;
}

interface DebuggerModalProps {
  open: boolean;
  onClose: () => void;
  code: string;
}

const DebuggerModal: React.FC<DebuggerModalProps> = ({ open, onClose, code }) => {
  const [modalState, setModalState] = useRecoilState(authModalState);

  // Pyodide and script state
  const [pyodide, setPyodide] = useState<any | null>(null);
  const [tracerScript, setTracerScript] = useState<string | null>(null);
  
  // Execution state
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [traceSteps, setTraceSteps] = useState<TraceStep[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [output, setOutput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Editor state
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof monaco | null>(null); // --- (FIX) Ref to store monaco instance
  const decorationsRef = useRef<string[]>([]);

  // 1. Load Pyodide and the Python tracer script
  useEffect(() => {
    if (open) {
      const loadDebugger = async () => {
        setIsLoading(true);
        setErrorMessage('');
        try {
          // Load Pyodide
          const pyodideInstance = await window.loadPyodide({
            indexURL: "https://cdn.jsdelivr.net/pyodide/v0.25.1/full/"
          });
          setPyodide(pyodideInstance);
          
          // Load the tracer script from the /public folder
          const response = await fetch('/trace.py');
          const script = await response.text();
          setTracerScript(script);
          
          setIsLoading(false);
        } catch (err) {
          console.error("Failed to load Pyodide:", err);
          setErrorMessage("Failed to load visualizer environment.");
          setIsLoading(false);
        }
      };
      loadDebugger();
    }
  }, [open]); // Re-load when the modal is opened

  // 2. Function to run the code and get the trace
  const runTracer = async () => {
    if (!pyodide || !tracerScript || isRunning) return;

    setIsRunning(true);
    handleReset(); // Clear old trace
    setErrorMessage('');

    try {
      // Pass the user's code into the Pyodide environment
      pyodide.globals.set('user_code', code);
      
      // Run the tracer script. This executes the user's code.
      const traceJson = await pyodide.runPythonAsync(tracerScript);
      const trace: TraceStep[] = JSON.parse(traceJson);
      
      if (trace.length > 0) {
        setTraceSteps(trace);
        // Check if the last step was an error
        const lastStep = trace[trace.length - 1];
        if (lastStep.error) {
          setErrorMessage(`Error on line ${lastStep.line}: ${lastStep.error}`);
        } else {
          setOutput("Execution finished.");
        }
      } else {
        setErrorMessage("Execution produced no output.");
      }
    } catch (err: any) {
      console.error("Error running tracer:", err);
      setErrorMessage(err.message);
    } finally {
      setIsRunning(false);
    }
  };

  // 3. Handle editor mount to get a ref
  const handleEditorMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    monacoRef.current = monacoInstance; // --- (FIX) Store the monaco instance in our ref
  };

  // 4. Highlight the current line in the editor
  useEffect(() => {
    // --- (FIX) Use the monaco instance from the ref
    const monacoInstance = monacoRef.current; 
    
    // --- (FIX) Check the ref instance
    if (!editorRef.current || traceSteps.length === 0 || !monacoInstance) return;

    const editor = editorRef.current;
    const step = traceSteps[currentStep];

    // Highlight the current execution line
    const newDecorations = [
      {
        // --- (FIX) Use the monaco instance from the ref
        range: new monacoInstance.Range(step.line, 1, step.line, 1),
        options: {
          isWholeLine: true,
          className: 'highlighted-line',
          glyphMarginClassName: 'highlighted-glyph',
        }
      }
    ];

    // 'decorationsRef.current' holds the IDs of old decorations
    decorationsRef.current = editor.deltaDecorations(
      decorationsRef.current,
      newDecorations
    );

    // Reveal the line
    editor.revealLineInCenter(step.line);

  }, [currentStep, traceSteps]); // (FIX) removed refs from dependency array


  // 5. Control handlers
  const handleNext = () => {
    if (currentStep < traceSteps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleReset = () => {
    setTraceSteps([]);
    setCurrentStep(0);
    setOutput('');
    setErrorMessage('');
    if (editorRef.current) {
      editorRef.current.deltaDecorations(decorationsRef.current, []);
    }
    decorationsRef.current = [];
  };

  // 6. Get current variables
  const currentVars = traceSteps[currentStep]?.variables || {};

  // This is the check from [pid].tsx to make sure it's the right modal
  const isDebugView = open && modalState.view === 'debug';
  if (!isDebugView) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-70 backdrop-blur-sm">
      <div className="relative w-full max-w-6xl h-[80vh] bg-gray-800 rounded-2xl shadow-xl border border-gray-700 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white">Code Visualizer</h2>
          <button
            onClick={onClose} // Use the prop from [pid].tsx
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Body (matches your PDF layout) */}
        {isLoading ? (
          <div className="flex-grow flex items-center justify-center">
            <Loader2 className="animate-spin h-10 w-10 text-indigo-400" />
            <span className="ml-4 text-slate-300">Loading Visualizer Environment...</span>
          </div>
        ) : (
          <div className="flex-grow p-4 overflow-hidden">
            <Split className="split h-full" gutterSize={8}>
              {/* Left Pane: Code Editor */}
              <div className="h-full bg-gray-900 rounded-lg overflow-hidden">
                <style>{`
                  .highlighted-line {
                    background-color: #3b3b58; 
                    border-left: 2px solid #a7a7d4;
                  }
                  .highlighted-glyph {
                    background-color: #a7a7d4;
                  }
                `}</style>
                <Editor
                  height="100%"
                  language="python"
                  theme="vs-dark"
                  value={code} // Pre-filled with code from the problem
                  onMount={handleEditorMount}
                  options={{
                    readOnly: true,
                    selectOnLineNumbers: true,
                    glyphMargin: true,
                  }}
                />
              </div>

              {/* Right Pane: Variables, Call Stack, Output */}
              <div className="flex flex-col space-y-4 h-full">
                {/* Variables */}
                <div className="flex-1 bg-gray-900 p-4 rounded-lg overflow-auto">
                  <h3 className="text-white font-semibold mb-2">Variables</h3>
                  <div className="text-sm text-slate-300 font-mono">
                    {traceSteps.length > 0 ? (
                      Object.entries(currentVars).map(([key, value]) => (
                        <p key={key}>
                          <span className="text-blue-400">{key}</span>: 
                          <span className="text-green-400 ml-2">{JSON.stringify(value)}</span>
                        </p>
                      ))
                    ) : (
                      <p className="text-slate-500">Run the tracer to see variables.</p>
                    )}
                  </div>
                </div>
                
                {/* Call Stack */}
                <div className="h-1f/3 bg-gray-900 p-4 rounded-lg overflow-auto">
                  <h3 className="text-white font-semibold mb-2">Call Stack</h3>
                  <div className="text-sm text-slate-300 font-mono">
                    {traceSteps[currentStep]?.call_stack.map((func, i) => (
                      <p key={i}>{func}</p>
                    ))}
                  </div>
                </div>

                {/* Output */}
                <div className="h-1/4 bg-gray-900 p-4 rounded-lg overflow-auto">
                  <h3 className="text-white font-semibold mb-2">Output</h3>
                  <pre className={`text-sm font-mono ${errorMessage ? 'text-red-400' : 'text-slate-300'}`}>
                    {errorMessage || output}
                  </pre>
                </div>
              </div>
            </Split>
          </div>
        )}

        {/* Footer: Controls (matches your PDF) */}
        <div className="p-4 border-t border-gray-700 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <button 
              onClick={runTracer}
              disabled={isLoading || isRunning}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-500 transition-colors flex items-center space-x-2 disabled:opacity-50"
            >
              {isRunning ? <Loader2 className="animate-spin" size={18} /> : <Play size={18} />}
              <span>Run Tracer</span>
            </button>
            <button 
              onClick={handleReset}
              disabled={isLoading || isRunning || traceSteps.length === 0}
              className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-500 transition-colors flex items-center space-x-2 disabled:opacity-50"
            >
              <RefreshCw size={18} />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex items-center space-x-3 flex-grow justify-center px-10">
            <button 
              onClick={handlePrev} 
              disabled={isLoading || isRunning || currentStep === 0}
              className="p-2 bg-gray-600 text-white rounded-lg hover:bg-gray-500 transition-colors disabled:opacity-50"
            >
              <ChevronLeft size={20} />
            </button>
            
            <input
              type="range"
              min="0"
              max={traceSteps.length > 0 ? traceSteps.length - 1 : 0}
              value={currentStep}
              onChange={(e) => setCurrentStep(Number(e.target.value))}
              disabled={isLoading || isRunning || traceSteps.length === 0}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            
            <button 
              onClick={handleNext} 
              disabled={isLoading || isRunning || currentStep === traceSteps.length - 1}
              className="p-2 bg-gray-600 text-white rounded-lg hover:bg-gray-500 transition-colors disabled:opacity-50"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          <span className="text-gray-400 text-sm font-mono">
            Step {traceSteps.length > 0 ? currentStep + 1 : 0} / {traceSteps.length}
          </span>
        </div>
      </div>
    </div>
  );
};

export default DebuggerModal;