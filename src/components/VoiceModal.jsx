import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Mic, MicOff, Search, Sparkles, Square, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStore } from '../context/StoreContext.jsx';

const EXAMPLE_VOICE_PROMPTS = [
  'Find me a laptop for programming under ₹60,000 with 16 GB RAM, good battery life and a lightweight design.',
  'I want a complete work-from-home setup under ₹35,000 with monitor, keyboard, mouse, webcam and ergonomic chair.',
  'Gaming setup under ₹80,000 with RTX graphics, 144Hz monitor and accessories.',
];

export default function VoiceModal({ onTranscriptApplied }) {
  const navigate = useNavigate();
  const { voiceOpen, setVoiceOpen, voiceTarget, capabilities, addToast } = useStore();

  const [transcript, setTranscript] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'listening' | 'transcribing' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    if (!voiceOpen) {
      stopAll();
      setStatus('idle');
      setErrorMsg('');
    }
  }, [voiceOpen]);

  const stopAll = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
  };

  const startBrowserSpeech = () => {
    if (!SpeechRecognition) {
      if (capabilities.whisperAvailable) {
        startWhisperRecording();
      } else {
        setStatus('error');
        setErrorMsg(
          'Your browser does not support Web Speech API. Use Chrome/Edge or type/edit your shopping goal below.'
        );
      }
      return;
    }

    try {
      setErrorMsg('');
      const rec = new SpeechRecognition();
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.continuous = true;

      let finalText = transcript ? `${transcript} ` : '';
      rec.onstart = () => setStatus('listening');
      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalText += `${piece} `;
          else interim += piece;
        }
        setTranscript(`${finalText}${interim}`.trim());
      };
      rec.onerror = (event) => {
        if (event.error === 'not-allowed') {
          setErrorMsg('Microphone permission denied. Please allow microphone access in your browser settings.');
        } else if (event.error === 'no-speech') {
          setErrorMsg('No speech detected. Speak clearly and try again.');
        } else {
          setErrorMsg(`Voice recognition issue: ${event.error}. You can edit the text manually.`);
        }
        setStatus('error');
      };
      rec.onend = () => {
        setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
      };
      recognitionRef.current = rec;
      rec.start();
    } catch (err) {
      setStatus('error');
      setErrorMsg(err.message || 'Could not start microphone.');
    }
  };

  const startWhisperRecording = async () => {
    try {
      setErrorMsg('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setStatus('transcribing');
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'voice.webm');
          const res = await api.upload('/api/ai/transcribe', fd);
          setTranscript((prev) => `${prev ? `${prev} ` : ''}${res.transcript}`.trim());
          setStatus('idle');
          addToast('Transcribed with Whisper AI', 'success');
        } catch (err) {
          setErrorMsg(err.message);
          setStatus('error');
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setStatus('listening');
    } catch {
      setStatus('error');
      setErrorMsg('Microphone permission denied. Please allow access or type below.');
    }
  };

  const toggleRecording = () => {
    if (status === 'listening') {
      stopAll();
      if (!capabilities.whisperAvailable || SpeechRecognition) setStatus('idle');
    } else {
      startBrowserSpeech();
    }
  };

  const handleSubmit = (mode) => {
    const clean = transcript.trim();
    if (!clean) {
      addToast('Speak or type a shopping requirement first.', 'warning');
      return;
    }
    stopAll();
    setVoiceOpen(false);
    if (voiceTarget === 'assistant' && mode === 'mission') {
      window.dispatchEvent(new CustomEvent('cartpilot:assistant-voice', { detail: { text: clean } }));
      setTranscript('');
      return;
    }
    if (onTranscriptApplied && mode === 'callback') {
      onTranscriptApplied(clean);
      return;
    }
    if (mode === 'search') {
      navigate(`/products?q=${encodeURIComponent(clean)}`);
    } else {
      navigate(`/mission?goal=${encodeURIComponent(clean)}`);
    }
    setTranscript('');
  };

  if (!voiceOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-ink-200 bg-white p-6 shadow-elevated">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-ink-900">Voice Shopping</h3>
            <p className="mt-0.5 text-xs text-ink-500">
              Speak your shopping goal, product name, or budget naturally.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setVoiceOpen(false)}
            className="rounded-xl p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Recording button */}
        <div className="my-6 flex flex-col items-center">
          <div className="relative">
            {status === 'listening' && (
              <span className="animate-pulse-ring absolute inset-0 rounded-full bg-brand-500/40" />
            )}
            <button
              type="button"
              onClick={toggleRecording}
              className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition ${
                status === 'listening'
                  ? 'bg-rose-500 hover:bg-rose-600'
                  : 'bg-gradient-to-br from-brand-600 to-cyan-500 hover:scale-105'
              }`}
            >
              {status === 'listening' ? (
                <Square className="h-7 w-7 fill-current" />
              ) : (
                <Mic className="h-8 w-8" />
              )}
            </button>
          </div>
          <div className="mt-3 text-sm font-semibold text-ink-700">
            {status === 'listening'
              ? 'Listening… speak your shopping goal & budget'
              : status === 'transcribing'
              ? 'Transcribing audio…'
              : status === 'error'
              ? 'Voice capture paused'
              : 'Tap microphone to start speaking'}
          </div>
        </div>

        {errorMsg && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Editable transcript */}
        <label className="block text-xs font-semibold text-ink-600">
          Recognized transcript (edit freely before running)
        </label>
        <textarea
          rows={3}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder='e.g. "Find me a laptop for programming under ₹60,000 with 16 GB RAM and good battery life"'
          className="input-field mt-1.5 resize-none"
        />

        {/* Quick example chips */}
        <div className="mt-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">
            Or try a sample voice prompt
          </div>
          <div className="mt-1.5 flex flex-col gap-1.5">
            {EXAMPLE_VOICE_PROMPTS.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setTranscript(ex)}
                className="rounded-xl border border-ink-200 bg-ink-50 px-3 py-1.5 text-left text-[11px] text-ink-700 transition hover:border-brand-300 hover:bg-brand-50"
              >
                “{ex}”
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {capabilities.whisperAvailable && status !== 'listening' && (
            <button
              type="button"
              onClick={startWhisperRecording}
              className="btn-secondary mr-auto px-3 py-2 text-xs"
            >
              <MicOff className="h-3.5 w-3.5 hidden" />
              Use Whisper STT
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSubmit('search')}
            className="btn-secondary px-4 py-2 text-xs"
          >
            <Search className="h-3.5 w-3.5" />
            Search Catalogue
          </button>
          <button
            type="button"
            onClick={() => handleSubmit('mission')}
            className="btn-primary px-4 py-2 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {voiceTarget === 'assistant' ? 'Send to AI Assistant' : 'Build Mission Baskets'}
          </button>
        </div>
      </div>
    </div>
  );
}
