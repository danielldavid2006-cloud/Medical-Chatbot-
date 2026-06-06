import React from 'react';
import { DiagnosticChatbot } from './components/DiagnosticChatbot';
import './index.css';

function App() {
  return (
    <div className="App min-h-screen w-full bg-gradient-to-br from-blue-50 via-indigo-50 to-gray-50 flex items-center justify-center p-6 md:p-4">
      {/* Professional Desktop Layout - Centered Container */}
      <main 
        className="w-full h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden border border-gray-100"
        style={{
          maxWidth: '900px',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.12)'
        }}
      >
        <DiagnosticChatbot />
      </main>
    </div>
  );
}

export default App;
