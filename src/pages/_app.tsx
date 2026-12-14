// src/pages/_app.tsx

import 'react-toastify/dist/ReactToastify.css';
import '../styles/globals.css';

import type { AppProps } from 'next/app';
import { RecoilRoot } from 'recoil';

import ConnectModal from '@/components/Workspace/ConnectModal';
import { ToastContainer } from 'react-toastify';
import Script from "next/script";

function MyApp({ Component, pageProps }: AppProps) {
  return (
    <RecoilRoot>

      {/* 👉 MUST be loaded BEFORE any page tries to use io() */}
      <Script 
        src="/socket.io/socket.io.js" 
        strategy="beforeInteractive"
      />
       <Script 
        src="https://cdn.jsdelivr.net/pyodide/v0.25.1/full/pyodide.js"
        strategy="beforeInteractive" 
      />

      <Component {...pageProps} />

      {/* Your global modals */}
      <ConnectModal />

      {/* Toasts */}
      <ToastContainer />
    </RecoilRoot>
  );
}

export default MyApp;
