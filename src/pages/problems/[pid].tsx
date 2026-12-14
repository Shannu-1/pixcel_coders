import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { mockProblems } from '../../MockProblems/problems';
import type { Problem } from '../../MockProblems/problems';
import ProblemPageNavbar from '../../components/Workspace/ProblemPageNavbar';
import ProblemWorkspace from '../../components/Workspace/ProblemWorkspace';
import { TestResult } from '../../components/Workspace/TestcaseSection';

// --- (NEW) IMPORTS ---
import { useRecoilState } from 'recoil'; // We need set AND value
import { authModalState, AuthModalView } from '../../atoms/authModalAtom';

// Import ALL your modals using their correct relative paths
import LoginModal from '../../components/Modals/Login';
import SignupModal from '../../components/Modals/Signup';
import ResetPasswordModal from '../../components/Modals/Resetpassword';
import ConnectModal from '../../components/Workspace/ConnectModal';
import DebuggerModal from '../../components/Modals/DebuggerModal'; // Assuming this is the correct path

// --- (END NEW) IMPORTS ---


const ProblemPage: React.FC = () => {
    const router = useRouter();
    const { pid } = router.query;
    const [problem, setProblem] = useState<Problem | null>(null);

    // --- (NEW) Get both value and setter for the modal state ---
    const [modalState, setModalState] = useRecoilState(authModalState);

    // SEPARATED STATE: One for 'Run', one for 'Submit'
    const [runResult, setRunResult] = useState<TestResult | null>(null);
    const [submissionResult, setSubmissionResult] = useState<TestResult | null>(null);
    
    const [isLoadingRun, setIsLoadingRun] = useState<boolean>(false);
    const [isLoadingSubmit, setIsLoadingSubmit] = useState<boolean>(false);
    const [activeTestCaseId, setActiveTestCaseId] = useState<number>(0);
    const [userCode, setUserCode] = useState<string>("");

    const [leftPaneView, setLeftPaneView] = useState<'description' | 'submissions'>('description');
    const [timeComplexity, setTimeComplexity] = useState<string | null>(null);

    // --- Timer State ---
    const [seconds, setSeconds] = useState(0);
    const [isActive, setIsActive] = useState(false);
    const [timerHasStarted, setTimerHasStarted] = useState(false);
    const intervalRef = useRef<NodeJS.Timeout | null>(null);

    // --- (NEW) Modal Switching Logic ---
    // These functions are passed as props to the auth modals
    const setModalView = (view: AuthModalView) => {
        setModalState({ open: true, view });
    };

    const closeModal = () => {
        setModalState({ open: false, view: 'login' }); // Reset to default view on close
    };
    // --- (END NEW) Modal Switching Logic ---


    useEffect(() => {
        if (pid) {
            const foundProblem = mockProblems.find(p => p.titleId === pid as string);
            if (foundProblem) {
                setProblem(foundProblem);
                setUserCode(foundProblem.starterCode);
            }
        }
    }, [pid]);

    // ... (Your handleRun logic is perfect, no changes) ...
    const handleRun = async () => {
        if (!problem) return;
        setIsLoadingRun(true);
        setRunResult(null);

        const currentCase = problem.examples[activeTestCaseId];
        
        try {
            const response = await fetch('/api/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: userCode, language: "python", input: currentCase.inputText, problemId: problem.titleId }),
            });
            const result = await response.json();
            const output = result.output ? result.output.trim() : "";
            const expectedOutput = currentCase.outputText.trim();

            if (result.status === 'Accepted' && output === expectedOutput) {
                setRunResult({ status: "Accepted", output: result.output });
            } else {
                setRunResult({ status: "Wrong Answer", output: result.output || result.message });
            }
        } catch (error: any) {
            setRunResult({ status: "Error", output: error.message });
        } finally {
            setIsLoadingRun(false);
        }
    };

    // ... (Your handleSubmit logic is perfect, no changes) ...
    const handleSubmit = async () => {
        if (!problem) return;
        setIsLoadingSubmit(true);
        setSubmissionResult(null);
        setTimeComplexity(null);
        setLeftPaneView('submissions'); // Immediately switch to submission view
        
        try {
            const response = await fetch('/api/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: userCode, language: "python", problemId: problem.titleId }),
            });
            const result = await response.json();
            setSubmissionResult(result);

            if (result.status === "Accepted") {
                const analysisRes = await fetch('/api/analyze', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: userCode }),
                });
                const analysisResult = await analysisRes.json();
                setTimeComplexity(analysisResult.complexity);
            }
        } catch (error: any) {
            setSubmissionResult({ status: "Error", output: error.message });
        } finally {
            setIsLoadingSubmit(false);
        }
    };

    // ... (Your Timer Logic is perfect, no changes) ...
    useEffect(() => {
        if (isActive) {
            intervalRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
        } else if (intervalRef.current) {
            clearInterval(intervalRef.current);
        }
        return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
    }, [isActive]);

    const onTimerStart = () => { setIsActive(true); setTimerHasStarted(true); };
    const onTimerStop = () => setIsActive(false);
    const onTimerReset = () => { setIsActive(false); setTimerHasStarted(false); setSeconds(0); };

    if (!problem) {
        return <div className="min-h-screen bg-gray-900 flex justify-center items-center text-white"><p>Loading...</p></div>;
    }

    return (
        <div className="min-h-screen bg-gradient-to-b from-slate-900 to-gray-900 font-sans text-white">
            <ProblemPageNavbar 
                timerHasStarted={timerHasStarted}
                timerIsActive={isActive}
                seconds={seconds}
                onTimerStart={onTimerStart}
                onTimerStop={onTimerStop}
                onTimerReset={onTimerReset}
            />
            <ProblemWorkspace
                problem={problem}
                runResult={runResult}
                submissionResult={submissionResult}
                isLoadingRun={isLoadingRun}
                isLoadingSubmit={isLoadingSubmit}
                activeTestCaseId={activeTestCaseId}
                setActiveTestCaseId={setActiveTestCaseId}
                userCode={userCode}
                setUserCode={setUserCode}
                onRun={handleRun}
                onSubmit={handleSubmit}
                leftPaneView={leftPaneView}
                setLeftPaneView={setLeftPaneView}
                timeComplexity={timeComplexity}
            />

            {/* --- (NEW) RENDER MODALS WITH PROPS --- */}
            {modalState.open && (
                <>
                    {modalState.view === 'login' && 
                        <LoginModal 
                            onSwitchToSignup={() => setModalView('signup')}
                            onSwitchToReset={() => setModalView('resetPassword')}
                        />
                    }
                    {modalState.view === 'signup' && 
                        <SignupModal 
                            onSwitchToLogin={() => setModalView('login')}
                        />
                    }
                    {modalState.view === 'resetPassword' && 
                        <ResetPasswordModal 
                            onSwitchToLogin={() => setModalView('login')}
                        />
                    }
                    
                    {/* These modals read from Recoil directly, so they don't need props */}
                    {modalState.view === 'connect' && <ConnectModal />}
                    
                    {/* This passes the required props to your original DebuggerModal */}
                    {modalState.view === 'debug' && 
                        <DebuggerModal 
                            open={true}
                            onClose={closeModal}
                            code={userCode}
                        />
                    }
                </>
            )}
            {/* --- (END NEW) RENDER MODALS --- */}
        </div>
    );
};

export default ProblemPage;