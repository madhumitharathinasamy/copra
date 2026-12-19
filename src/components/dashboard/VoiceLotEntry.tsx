"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { parseSpokenLotText, type ParsedVoiceLot } from "@/lib/lots/voice-parser";
import type { PreferredLanguage } from "@/types/database";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface VoiceLotEntryProps {
  defaultEnabled: boolean;
  highContrast: boolean;
  largeTouchTargets: boolean;
  preferredLanguage: PreferredLanguage;
  onApplyParsed: (parsed: ParsedVoiceLot, transcript: string) => void;
  onAnnouncement: (message: string) => void;
}

export function VoiceLotEntry({
  defaultEnabled,
  highContrast,
  largeTouchTargets,
  preferredLanguage,
  onApplyParsed,
  onAnnouncement,
}: VoiceLotEntryProps) {
  const [expanded, setExpanded] = useState(defaultEnabled);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speechLang, setSpeechLang] = useState<"en-IN" | "ta-IN">(
    preferredLanguage === "ta" ? "ta-IN" : "en-IN"
  );
  const [audioFeedbackEnabled, setAudioFeedbackEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [statusMessage, setStatusMessage] = useState<string>(
    "Tap Start Voice Entry or dictate into the transcript box."
  );

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const transcriptRef = useRef("");
  transcriptRef.current = transcript;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));

    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors.
      }
    };
  }, []);

  const speakConfirmation = useCallback(
    (text: string) => {
      if (!audioFeedbackEnabled || typeof window === "undefined") return;
      if (!("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = speechLang;
        utterance.rate = 0.98;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore speech synthesis errors on restricted mobile browsers.
      }
    },
    [audioFeedbackEnabled, speechLang]
  );

  const applyTranscript = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned) {
        const msg =
          "No spoken text detected. Please speak or enter the owner name, coconut count, and optional weight.";
        setStatusMessage(msg);
        onAnnouncement(msg);
        return;
      }

      const parsed = parseSpokenLotText(cleaned);
      onApplyParsed(parsed, cleaned);

      const ownerSummary = parsed.supplierName || "not detected";
      const countSummary = parsed.coconutCount || "not detected";
      const weightSummary = parsed.coconutWeightKg
        ? `${parsed.coconutWeightKg} kilograms`
        : "left optional";

      const confirmationSpeech = `Populated coconut owner ${ownerSummary}, ${countSummary} coconuts, weight ${weightSummary}. Please verify and confirm before saving.`;
      setStatusMessage(confirmationSpeech);
      onAnnouncement(confirmationSpeech);
      speakConfirmation(confirmationSpeech);
    },
    [onAnnouncement, onApplyParsed, speakConfirmation]
  );

  function startListening() {
    if (typeof window === "undefined") return;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!SpeechRec) {
      const msg =
        "Live microphone recognition is unavailable in this browser. Use your mobile keyboard mic or phone Gemini to dictate into the Spoken Transcript box below.";
      setStatusMessage(msg);
      onAnnouncement(msg);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = speechLang;
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        let combined = "";
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0]?.transcript ?? "";
        }
        setTranscript(combined.trim());
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        const msg =
          event.error === "not-allowed"
            ? "Microphone permission was denied. Allow microphone access or use mobile keyboard voice dictation below."
            : `Voice recognition stopped (${event.error}). You can edit or apply the transcript below.`;
        setStatusMessage(msg);
        onAnnouncement(msg);
      };

      recognition.onend = () => {
        setIsListening(false);
        if (transcriptRef.current.trim()) {
          applyTranscript(transcriptRef.current);
        }
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      const listeningMsg =
        "Listening. Speak the Coconut Owner Name, Number of Coconuts, and optional Weight of Coconuts.";
      setStatusMessage(listeningMsg);
      onAnnouncement(listeningMsg);
      recognition.start();
    } catch {
      setIsListening(false);
      setStatusMessage(
        "Unable to start microphone capture. Use mobile keyboard voice dictation below."
      );
    }
  }

  function stopListening() {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors.
    }
    setIsListening(false);
  }

  const touchBtn = largeTouchTargets ? "min-h-[48px] px-4 py-3" : "min-h-[44px] px-4 py-2.5";
  const cardBorder = highContrast
    ? "border-2 border-stone-900 bg-white text-stone-950"
    : "border border-emerald-300 bg-emerald-50/50 text-stone-900";

  return (
    <section
      aria-labelledby="voice-entry-heading"
      className={`rounded-2xl p-5 shadow-sm ${cardBorder}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="voice-entry-heading"
            className="text-base font-bold text-stone-950"
          >
            Hands-Free Voice Entry
          </h2>
          <p className="mt-0.5 text-xs text-stone-700">
            Speak or dictate Owner Name, Number of Coconuts, and optional Weight
            (e.g. &ldquo;Owner Velaiyuthasamy, 10000 coconuts, weight 4500
            kg&rdquo;).
          </p>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="voice-entry-panel"
          onClick={() => setExpanded((prev) => !prev)}
          className={`rounded-xl border border-stone-400 bg-white text-xs font-bold text-stone-900 transition hover:bg-stone-100 ${touchBtn}`}
        >
          {expanded ? "Hide Voice Panel" : "Open Voice Entry"}
        </button>
      </div>

      {expanded ? (
        <div id="voice-entry-panel" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {speechSupported ? (
              <button
                type="button"
                aria-pressed={isListening}
                onClick={isListening ? stopListening : startListening}
                className={`rounded-xl text-sm font-bold text-white transition ${touchBtn} ${
                  isListening
                    ? "bg-red-700 hover:bg-red-800"
                    : "bg-emerald-800 hover:bg-emerald-900"
                }`}
              >
                {isListening ? "Stop Listening" : "Start Voice Entry"}
              </button>
            ) : null}

            <div className="flex items-center gap-2">
              <label
                htmlFor="voice-lang-select"
                className="text-xs font-bold text-stone-900"
              >
                Voice Language
              </label>
              <select
                id="voice-lang-select"
                value={speechLang}
                onChange={(e) =>
                  setSpeechLang(e.target.value as "en-IN" | "ta-IN")
                }
                className={`rounded-xl border border-stone-400 bg-white text-xs font-semibold text-stone-950 ${touchBtn}`}
              >
                <option value="en-IN">English (India)</option>
                <option value="ta-IN">தமிழ் (Tamil)</option>
              </select>
            </div>

            <button
              type="button"
              aria-pressed={audioFeedbackEnabled}
              onClick={() => setAudioFeedbackEnabled((v) => !v)}
              className={`rounded-xl border border-stone-400 bg-white text-xs font-bold text-stone-900 transition hover:bg-stone-100 ${touchBtn}`}
            >
              Audio Readback: {audioFeedbackEnabled ? "On" : "Off"}
            </button>
          </div>

          <div>
            <label
              htmlFor="voice-transcript"
              className="block text-xs font-bold uppercase tracking-wide text-stone-900"
            >
              Spoken Transcript (Mic, Mobile Keyboard Dictation, or Phone Gemini)
            </label>
            <textarea
              id="voice-transcript"
              rows={2}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              aria-describedby="voice-transcript-hint"
              placeholder='Example: "Owner Velaiyuthasamy, 10000 coconuts, weight 4500 kg"'
              className="mt-1.5 min-h-[72px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
            />
            <p id="voice-transcript-hint" className="mt-1 text-xs text-stone-700">
              Weight is optional. You can say or paste just the owner name and
              coconut count, then add weight later.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => applyTranscript(transcript)}
              className={`rounded-xl bg-stone-900 text-sm font-bold text-white transition hover:bg-stone-800 ${touchBtn}`}
            >
              Populate Fields from Voice
            </button>

            <button
              type="button"
              onClick={() => speakConfirmation(statusMessage)}
              className={`rounded-xl border border-stone-400 bg-white text-sm font-bold text-stone-900 transition hover:bg-stone-100 ${touchBtn}`}
            >
              Read Back Summary
            </button>
          </div>

          <p
            role="status"
            aria-live="polite"
            className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-xs font-medium text-stone-900"
          >
            {statusMessage}
          </p>
        </div>
      ) : null}
    </section>
  );
}
