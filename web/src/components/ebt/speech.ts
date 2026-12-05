// Read-aloud for the Einbürgerungstest via the browser's built-in speech synthesis
// (Web Speech API). No audio files: 460 questions × reshuffled options would be a lot
// of MP3s, and every modern browser/OS ships a German voice.

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

function germanVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return voices.find(v => v.lang === 'de-DE' && v.localService) ?? voices.find(v => v.lang.toLowerCase().startsWith('de'));
}

/** Speaks the parts one after another in German, replacing anything already playing. */
export function speak(parts: readonly string[], onEnd?: () => void): void {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const voice = germanVoice();
  const texts = parts.map(p => p.trim()).filter(Boolean);
  texts.forEach((text, i) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'de-DE';
    u.rate = 0.92;
    if (voice) u.voice = voice;
    if (i === texts.length - 1 && onEnd) {
      u.onend = onEnd;
      u.onerror = onEnd;
    }
    synth.speak(u);
  });
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}
