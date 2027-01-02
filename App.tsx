import React, { useEffect, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
} from "react-native";
import { StatusBar } from "expo-status-bar";

const GREEN = "#00FF9C";
const BLUE = "#00E5FF";
const WHITE = "#F5FFFF";
const MUTED = "#8DA3A0";
const BG = "#050709";

const ISLAMIC_TOPICS = [
  { title: "QURAN-E-KAREEM", subtitle: "Tilawat, tarjuma, tafseer aur Quranic guidance", prompt: "Quran-e-Kareem ke mutalliq meri rehnumai karein. Arabic ayat, surah aur ayat number, tarjuma aur reliable tafseer reference dein. Agar exact reference verify na ho to guess na karein." },
  { title: "HADITH & SUNNAH", subtitle: "Hadith, Sunnah aur source references", prompt: "Is masle par Quran aur authentic Hadith ki roshni mein jawab dein. Hadith collection, kitab aur number/baab ka reference sirf jab verify ho tab dein; grading mein ikhtilaf ho to wazeh karein." },
  { title: "SUNNI AQEEDAH", subtitle: "Aqeedah ke bunyadi masail aur istilahat", prompt: "Sunni Hanafi-Maturidi riwayat ke mutabiq is aqeedah ke masle ko asaan Roman Urdu mein samjhayen. Quran-o-Hadith aur mu'tabar Sunni ulema ke hawale dein; ikhtilafi masail mein adab rakhein." },
  { title: "FIQH-E-HANAFI", subtitle: "Taharat, namaz, roza, zakat aur Hajj", prompt: "Is masle ka Hanafi fiqh ke mutabiq jawab dein. Hukm, zaroori sharaait aur mu'tabar Hanafi fiqh source ka hawala dein. Agar doosre Sunni madhahib mein farq ho to mukhtasar batayein." },
  { title: "NAMAZ & IBADAT", subtitle: "Wuzu, ghusl, namaz aur rozmarra ibadat", prompt: "Mujhe is ibadat ka step-by-step tareeqa Sunni Hanafi fiqh ke mutabiq samjhayen, farz/wajib/sunnat ko alag batayein aur reliable reference dein." },
  { title: "DUA & AZKAR", subtitle: "Masnoon duaein, durood aur azkar", prompt: "Is mauqe ki masnoon dua ya zikr Arabic, Roman transliteration, tarjuma aur authentic source ke saath batayein. Be-sanat ya ghair-mustand alfaaz ko masnoon keh kar pesh na karein." },
  { title: "SEERAT-UN-NABI ﷺ", subtitle: "Rasoolullah ﷺ ki seerat aur akhlaq", prompt: "Seerat-un-Nabi ﷺ ka ye waqia mustanad tareekhi aur hadith sources ke saath samjhayen. Riwayat ki haisiyat wazeh karein aur ghair-sabit waqia ko yaqini na kahein." },
  { title: "ISLAMIC HISTORY", subtitle: "Khulafa-e-Rashideen aur Islami tareekh", prompt: "Is Islami tareekhi waqia ko mu'tabar sources ke hawale se neutral aur adab ke saath samjhayen. Mukhtalif riwayat hon to unhein alag wazeh karein." },
  { title: "RAMADAN & ZAKAT", subtitle: "Roza, sehri, iftar, zakat aur fitrana", prompt: "Ramadan/roza/zakat ke is masle ko Hanafi fiqh ke mutabiq samjhayen. Nisab ya current monetary amount poochha ho to date aur local currency ke mutabiq calculation ki zaroorat wazeh karein." },
  { title: "ISLAMIC LEARNING", subtitle: "Bachchon ke lessons, quiz aur basic Deen", prompt: "Mujhe beginner-friendly Islamic lesson Roman Urdu mein banakar dein, Sunni Hanafi bunyadi taleem ke mutabiq, authentic references aur 5 sawalon ke quiz ke saath." },
];

// Browser deployments call their own origin (including Netlify Deploy Previews).
// Native Android builds keep using the production API unless explicitly overridden.
const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  (Platform.OS === "web" && typeof window !== "undefined"
    ? window.location.origin
    : "https://zayron-ai.netlify.app");

type ChatMessage = { role: "user" | "assistant"; content: string };
type RecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [memoryLoaded, setMemoryLoaded] = useState(false);
  const [voiceReplies, setVoiceReplies] = useState(false);
  const [listening, setListening] = useState(false);
  const [recognition, setRecognition] = useState<RecognitionLike | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") {
      setMemoryLoaded(true);
      return;
    }
    try {
      const saved = window.localStorage.getItem("zayron-chat-memory-v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed.filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string").slice(-40));
        }
      }
    } catch {
      // Blocked or corrupt browser storage must not prevent chat from opening.
    } finally {
      setMemoryLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!memoryLoaded || Platform.OS !== "web" || typeof window === "undefined") return;
    try {
      if (memoryEnabled) window.localStorage.setItem("zayron-chat-memory-v1", JSON.stringify(messages.slice(-40)));
      else window.localStorage.removeItem("zayron-chat-memory-v1");
    } catch {
      setError("Browser memory storage is unavailable. Chat will still work until this page is closed.");
    }
  }, [messages, memoryEnabled, memoryLoaded]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [adultMode, setAdultMode] = useState(false);
  const [showAgeGate, setShowAgeGate] = useState(false);
  const [birthDate, setBirthDate] = useState("");
  const [ageGateError, setAgeGateError] = useState("");
  const [activeScreen, setActiveScreen] = useState<"chat" | "images" | "islamic">("chat");
  const [islamicMode, setIslamicMode] = useState(false);
  const [imagePrompt, setImagePrompt] = useState("");
  const [imageRatio, setImageRatio] = useState("1:1");
  const [imageCategory, setImageCategory] = useState("general");
  const [imageBusy, setImageBusy] = useState(false);
  const [generatedImage, setGeneratedImage] = useState("");
  const [imageError, setImageError] = useState("");

  async function generateImage() {
    const prompt = imagePrompt.trim();
    if (!prompt || imageBusy) return;
    if (imageCategory !== "general" && !adultMode) {
      setImageError("Turn on 18+ Adult Wellness Mode first to use Adult Art Studio.");
      return;
    }
    setImageBusy(true); setImageError(""); setGeneratedImage("");
    try {
      const baseUrl = API_BASE_URL.trim().replace(/\/+$/, "");
      const response = await fetch(baseUrl + "/.netlify/functions/generate-image", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, aspectRatio: imageRatio, category: imageCategory, adultMode }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Image generation failed. Please try again.");
      if (typeof data.image !== "string" || !data.image.startsWith("data:image/")) throw new Error("The image service returned an invalid image.");
      setGeneratedImage(data.image);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Could not generate image. Please try again.");
    } finally { setImageBusy(false); }
  }

  async function sendMessage() {
    const text = draft.trim();
    if (!text || sending) return;

    if (!API_BASE_URL.trim()) {
      setError("AI server address is not configured yet. Please finish the app setup.");
      return;
    }

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setDraft("");
    setError("");
    setSending(true);

    try {
      const baseUrl = API_BASE_URL.trim().replace(/\/+$/, "");
      const response = await fetch(`${baseUrl}/.netlify/functions/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages.slice(-12), mode: adultMode ? "adult_education" : islamicMode ? "islamic_sunni_hanafi" : "general" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not get a reply. Please try again.");
      if (typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error("The assistant returned an empty reply. Please try again.");
      }
      setMessages((current) => [...current, { role: "assistant", content: data.reply }]);
      if (voiceReplies && Platform.OS === "web" && typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(data.reply);
        utterance.lang = "en-IN";
        window.speechSynthesis.speak(utterance);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed. Please try again.");
    } finally {
      setSending(false);
    }
  }


  function toggleVoiceInput() {
    if (Platform.OS !== "web" || typeof window === "undefined") {
      setError("Voice input is not available in this native build yet. Use the keyboard for now.");
      return;
    }
    const browser = window as any;
    const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (listening && recognition) {
      recognition.stop();
      setListening(false);
      return;
    }
    if (!Recognition) {
      setError("This browser does not support voice input. Try Chrome on Android.");
      return;
    }
    const instance: RecognitionLike = new Recognition();
    instance.lang = "en-IN";
    instance.interimResults = false;
    instance.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) setDraft((current) => current ? current + " " + transcript : transcript);
    };
    instance.onend = () => setListening(false);
    instance.onerror = () => {
      setListening(false);
      setError("Voice input could not start. Check microphone permission and try again.");
    };
    setRecognition(instance);
    setError("");
    setListening(true);
    try { instance.start(); } catch {
      setListening(false);
      setError("Microphone is busy. Please try again.");
    }
  }

  function clearMemory() {
    setMessages([]);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      try { window.localStorage.removeItem("zayron-chat-memory-v1"); } catch { /* storage may be blocked */ }
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>ZAYRON <Text style={styles.brandAccent}>AI</Text></Text>
            <Text style={styles.subBrand}>PERSONAL INTELLIGENCE</Text>
          </View>
          <View style={styles.onlinePill}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineText}>ANDROID FIRST</Text>
          </View>
        </View>

        <View style={styles.titleArea}>
          <Text style={styles.greeting}>Your AI, <Text style={styles.green}>ready to help.</Text></Text>
          <Text style={styles.description}>Ask anything. ZAYRON is here to assist.</Text>
        </View>

        <View style={styles.navRow}>
          <Pressable onPress={() => { setActiveScreen("chat"); setIslamicMode(false); }} style={[styles.navButton, activeScreen === "chat" && styles.navActive]}><Text style={[styles.navText, activeScreen === "chat" && styles.navTextActive]}>AI CHAT</Text></Pressable>
          <Pressable onPress={() => setActiveScreen("islamic")} style={[styles.navButton, activeScreen === "islamic" && styles.navActive]}><Text style={[styles.navText, activeScreen === "islamic" && styles.navTextActive]}>☪ DEEN</Text></Pressable>
          <Pressable onPress={() => setActiveScreen("images")} style={[styles.navButton, activeScreen === "images" && styles.navActive]}><Text style={[styles.navText, activeScreen === "images" && styles.navTextActive]}>✦ IMAGE STUDIO</Text></Pressable>
        </View>
        <Pressable
          onPress={() => adultMode ? setAdultMode(false) : setShowAgeGate(true)}
          style={styles.adultModeButton}
        >
          <Text style={styles.adultModeButtonText}>{adultMode ? "18+ MODE ON · EXIT" : "18+ ADULT WELLNESS MODE"}</Text>
        </Pressable>
        {activeScreen === "chat" && (
          <View style={styles.assistantTools}>
            <Pressable onPress={toggleVoiceInput} style={[styles.toolButton, listening && styles.toolButtonActive]}>
              <Text style={styles.toolText}>{listening ? "● LISTENING..." : "🎙 VOICE INPUT"}</Text>
            </Pressable>
            <Pressable onPress={() => {
              const next = !voiceReplies;
              setVoiceReplies(next);
              if (!next && Platform.OS === "web" && typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
            }} style={[styles.toolButton, voiceReplies && styles.toolButtonActive]}>
              <Text style={styles.toolText}>{voiceReplies ? "VOICE REPLIES ON" : "VOICE REPLIES OFF"}</Text>
            </Pressable>
            <Pressable onPress={() => setMemoryEnabled((value) => !value)} style={[styles.toolButton, memoryEnabled && styles.toolButtonActive]}>
              <Text style={styles.toolText}>{memoryEnabled ? "MEMORY ON" : "MEMORY OFF"}</Text>
            </Pressable>
            <Pressable onPress={clearMemory} style={styles.toolButton}>
              <Text style={styles.toolText}>CLEAR CHAT</Text>
            </Pressable>
          </View>
        )}

        {activeScreen === "islamic" ? (
          <ScrollView style={styles.chat} contentContainerStyle={styles.studioContent}>
            <Text style={styles.studioEyebrow}>ZAYRON DEEN · ISLAMIC KNOWLEDGE</Text>
            <Text style={styles.studioTitle}>Deen-e-Islam</Text>
            <Text style={styles.studioSubtitle}>Sunni Hanafi learning with Quran, Sunnah and reliable references.</Text>
            <View style={styles.islamicNotice}><Text style={styles.islamicNoticeText}>Jawabat mein hawale dene ki koshish hogi. Hadith number, riwayat ki sehat ya fiqhi hukm verify na ho to ZAYRON andaza nahi lagayega. Sanjeeda fatwe ke liye mustanad Mufti se rujoo karein.</Text></View>
            {ISLAMIC_TOPICS.map((topic) => (
              <Pressable key={topic.title} onPress={() => { setDraft(topic.prompt); setIslamicMode(true); setActiveScreen("chat"); setError(""); }} style={styles.islamicTopic}>
                <View style={styles.islamicTopicCopy}><Text style={styles.islamicTopicTitle}>{topic.title}</Text><Text style={styles.islamicTopicSubtitle}>{topic.subtitle}</Text></View>
                <Text style={styles.islamicTopicArrow}>›</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : activeScreen === "images" ? (
          <ScrollView style={styles.chat} contentContainerStyle={styles.studioContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.studioEyebrow}>ZAYRON CREATIVE LAB</Text>
            <Text style={styles.studioTitle}>AI Image Studio</Text>
            <Text style={styles.studioSubtitle}>Turn your imagination into an image.</Text>
            <Text style={styles.fieldLabel}>IMAGE CATEGORY</Text>
            <View style={styles.ratioRow}>{[{ value: "general", label: "GENERAL" }, { value: "romantic", label: "ROMANTIC" }, { value: "sensual", label: "SENSUAL" }, { value: "educational", label: "EDUCATION" }].map((item) => <Pressable key={item.value} onPress={() => { setImageCategory(item.value); setImageError(""); }} style={[styles.ratioButton, imageCategory === item.value && styles.ratioSelected]}><Text style={[styles.ratioText, imageCategory === item.value && styles.ratioTextSelected]}>{item.label}</Text></Pressable>)}</View>
            {imageCategory !== "general" && <Text style={styles.studioHint}>{adultMode ? "18+ mode is on. Adult artwork stays tasteful, consensual and non-explicit." : "Adult Art Studio requires 18+ Adult Wellness Mode. Switch it on above first."}</Text>}
            <Text style={styles.fieldLabel}>DESCRIBE YOUR IMAGE</Text>
            <TextInput value={imagePrompt} onChangeText={(value) => { setImagePrompt(value); setImageError(""); }} placeholder="Example: cinematic 3D Islamic architecture at golden hour..." placeholderTextColor="#71817E" style={styles.promptInput} multiline maxLength={2000} />
            <Text style={styles.fieldLabel}>ASPECT RATIO</Text>
            <View style={styles.ratioRow}>{["1:1", "9:16", "16:9", "4:5"].map((ratio) => <Pressable key={ratio} onPress={() => setImageRatio(ratio)} style={[styles.ratioButton, imageRatio === ratio && styles.ratioSelected]}><Text style={[styles.ratioText, imageRatio === ratio && styles.ratioTextSelected]}>{ratio}</Text></Pressable>)}</View>
            <Pressable onPress={generateImage} disabled={!imagePrompt.trim() || imageBusy} style={[styles.generateButton, (!imagePrompt.trim() || imageBusy) && styles.sendDisabled]}>{imageBusy ? <ActivityIndicator color={BG} /> : <Text style={styles.generateText}>✦ GENERATE IMAGE</Text>}</Pressable>
            {!!imageError && <Text style={styles.errorText}>{imageError}</Text>}
            {imageBusy && <Text style={styles.studioHint}>Creating your image... this may take a little while.</Text>}
            {!!generatedImage && <View style={styles.resultCard}><Text style={styles.fieldLabel}>YOUR GENERATED IMAGE</Text><Image source={{ uri: generatedImage }} style={styles.generatedImage} resizeMode="contain" /><Pressable onPress={() => setGeneratedImage("")}><Text style={styles.clearImage}>CLEAR PREVIEW</Text></Pressable></View>}
            <Text style={styles.studioHint}>Image generation uses Cloudflare Workers AI with a daily free allowance. Usage is subject to Cloudflare's current limits.</Text>
          </ScrollView>
        ) : (
        <>
        <ScrollView
          style={styles.chat}
          contentContainerStyle={styles.chatContent}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.orbOuter}>
                <View style={styles.orbInner}><Text style={styles.orbLetter}>Z</Text></View>
              </View>
              <Text style={styles.emptyTitle}>Hello. I'm ZAYRON.</Text>
              <Text style={styles.emptyText}>Send your first message to start a conversation.</Text>
            </View>
          ) : messages.map((message, index) => (
            <View key={`${message.role}-${index}`} style={[
              styles.messageBubble,
              message.role === "user" ? styles.userBubble : styles.assistantBubble,
            ]}>
              <Text style={styles.messageRole}>{message.role === "user" ? "YOU" : "ZAYRON AI"}</Text>
              <Text style={styles.messageText}>{message.content}</Text>
            </View>
          ))}
          {sending && (
            <View style={[styles.messageBubble, styles.assistantBubble, styles.loadingBubble]}>
              <ActivityIndicator color={GREEN} size="small" />
              <Text style={styles.loadingText}>ZAYRON is thinking...</Text>
            </View>
          )}
          {!!error && <Text style={styles.errorText}>{error}</Text>}
        </ScrollView>

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Message ZAYRON..."
            placeholderTextColor="#71817E"
            style={styles.input}
            multiline
            maxLength={4000}
            editable={!sending}
            onSubmitEditing={sendMessage}
            returnKeyType="send"
          />
          <Pressable
            onPress={sendMessage}
            disabled={!draft.trim() || sending}
            style={[styles.sendButton, (!draft.trim() || sending) && styles.sendDisabled]}
          >
            <Text style={styles.sendText}>➤</Text>
          </Pressable>
        </View>
        <Text style={styles.footer}>AI CHAT PREVIEW · VOICE & LOCAL MEMORY PREVIEW</Text>
        </>
        )}
      </KeyboardAvoidingView>
      {showAgeGate && (
        <View style={styles.ageGateOverlay}>
          <View style={styles.ageGateCard}>
            <Text style={styles.ageGateEyebrow}>ZAYRON AI · RESTRICTED SECTION</Text>
            <Text style={styles.ageGateTitle}>18+ Adult Wellness</Text>
            <Text style={styles.ageGateCopy}>This separate section is intended only for adults. Enter your date of birth to continue. Your date of birth is checked on this screen and is not sent to the AI server.</Text>
            <TextInput value={birthDate} onChangeText={(value) => { setBirthDate(value); setAgeGateError(""); }} placeholder="YYYY-MM-DD" placeholderTextColor="#71817E" keyboardType="numbers-and-punctuation" style={styles.ageGateInput} maxLength={10} />
            {!!ageGateError && <Text style={styles.ageGateError}>{ageGateError}</Text>}
            <Text style={styles.ageGateNote}>Preview only: this is a self-declared age check, not identity or legal age verification. Stronger verification and privacy review are required before public release.</Text>
            <Pressable style={styles.ageGateContinue} onPress={() => {
              const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate.trim());
              if (!match) { setAgeGateError("Enter a valid date in YYYY-MM-DD format."); return; }
              const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
              const dob = new Date(year, month - 1, day);
              if (dob.getFullYear() !== year || dob.getMonth() !== month - 1 || dob.getDate() !== day || dob > new Date()) { setAgeGateError("Enter a valid date of birth."); return; }
              const now = new Date();
              let age = now.getFullYear() - year;
              if (now.getMonth() < month - 1 || (now.getMonth() === month - 1 && now.getDate() < day)) age--;
              if (age < 18) { setAgeGateError("Adult Mode is available only to adults aged 18 or older."); return; }
              setAdultMode(true); setShowAgeGate(false); setAgeGateError("");
            }}>
              <Text style={styles.ageGateContinueText}>CONTINUE TO ADULT MODE</Text>
            </Pressable>
            <Pressable onPress={() => { setShowAgeGate(false); setAgeGateError(""); }}><Text style={styles.ageGateCancel}>Cancel</Text></Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  keyboard: { flex: 1, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { color: WHITE, fontSize: 22, fontWeight: "900", letterSpacing: 2 },
  brandAccent: { color: GREEN },
  subBrand: { color: MUTED, fontSize: 9, letterSpacing: 2.4, marginTop: 4 },
  onlinePill: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: "#14523D", paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20 },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: GREEN },
  onlineText: { color: GREEN, fontSize: 8, fontWeight: "800", letterSpacing: 1 },
  titleArea: { marginTop: 28, marginBottom: 12 },
  greeting: { color: WHITE, fontSize: 21, fontWeight: "700" },
  green: { color: GREEN },
  description: { color: MUTED, fontSize: 12, marginTop: 7 },
  navRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  navButton: { borderWidth: 1, borderColor: "#245044", borderRadius: 12, paddingHorizontal: 13, paddingVertical: 9 },
  navActive: { borderColor: GREEN, backgroundColor: "#10251E" },
  navText: { color: MUTED, fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  navTextActive: { color: GREEN },
  assistantTools: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 9 },
  toolButton: { borderWidth: 1, borderColor: "#245044", borderRadius: 10, paddingHorizontal: 9, paddingVertical: 7 },
  toolButtonActive: { borderColor: GREEN, backgroundColor: "#10251E" },
  toolText: { color: GREEN, fontSize: 8, fontWeight: "800", letterSpacing: 0.4 },
  studioContent: { paddingVertical: 20, gap: 13 },
  islamicNotice: { borderWidth: 1, borderColor: "#245044", backgroundColor: "#0A1713", borderRadius: 13, padding: 12 },
  islamicNoticeText: { color: "#B6C9C2", fontSize: 11, lineHeight: 17 },
  islamicTopic: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: "#245044", backgroundColor: "#0A1112", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 15 },
  islamicTopicCopy: { flex: 1, gap: 5 },
  islamicTopicTitle: { color: GREEN, fontSize: 11, fontWeight: "900", letterSpacing: 0.8 },
  islamicTopicSubtitle: { color: MUTED, fontSize: 11, lineHeight: 16 },
  islamicTopicArrow: { color: BLUE, fontSize: 26, paddingLeft: 10 },
  studioEyebrow: { color: BLUE, fontSize: 9, fontWeight: "900", letterSpacing: 2 },
  studioTitle: { color: WHITE, fontSize: 25, fontWeight: "900" },
  studioSubtitle: { color: MUTED, fontSize: 12, marginBottom: 8 },
  fieldLabel: { color: BLUE, fontSize: 9, fontWeight: "900", letterSpacing: 1.2, marginTop: 8 },
  promptInput: { minHeight: 110, color: WHITE, backgroundColor: "#0A1112", borderWidth: 1, borderColor: "#245044", borderRadius: 15, padding: 13, textAlignVertical: "top", fontSize: 13 },
  ratioRow: { flexDirection: "row", gap: 8 },
  ratioButton: { flex: 1, borderWidth: 1, borderColor: "#245044", borderRadius: 10, paddingVertical: 11, alignItems: "center" },
  ratioSelected: { borderColor: GREEN, backgroundColor: "#10251E" },
  ratioText: { color: MUTED, fontSize: 11, fontWeight: "700" },
  ratioTextSelected: { color: GREEN },
  generateButton: { backgroundColor: GREEN, borderRadius: 13, padding: 15, alignItems: "center", marginTop: 5 },
  generateText: { color: BG, fontSize: 11, fontWeight: "900", letterSpacing: 1 },
  resultCard: { backgroundColor: "#0D1517", borderWidth: 1, borderColor: "#1B3434", borderRadius: 16, padding: 12, gap: 10, marginTop: 8 },
  generatedImage: { width: "100%", aspectRatio: 1, borderRadius: 10, backgroundColor: "#050709" },
  clearImage: { color: MUTED, textAlign: "center", fontSize: 9, fontWeight: "800", padding: 8 },
  studioHint: { color: MUTED, fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 6 },
  chat: { flex: 1 },
  chatContent: { flexGrow: 1, paddingVertical: 12, gap: 12 },
  emptyState: { flex: 1, minHeight: 300, alignItems: "center", justifyContent: "center" },
  orbOuter: { width: 112, height: 112, borderRadius: 56, borderWidth: 1, borderColor: "#087A55", alignItems: "center", justifyContent: "center", shadowColor: GREEN, shadowOpacity: 0.35, shadowRadius: 18, elevation: 8 },
  orbInner: { width: 82, height: 82, borderRadius: 41, backgroundColor: "#0A211B", borderWidth: 1.5, borderColor: GREEN, alignItems: "center", justifyContent: "center" },
  orbLetter: { color: GREEN, fontSize: 48, fontWeight: "200", textShadowColor: GREEN, textShadowRadius: 12 },
  emptyTitle: { color: WHITE, fontSize: 19, fontWeight: "700", marginTop: 24 },
  emptyText: { color: MUTED, fontSize: 12, marginTop: 8, textAlign: "center" },
  messageBubble: { maxWidth: "91%", padding: 14, borderRadius: 16, gap: 7 },
  userBubble: { alignSelf: "flex-end", backgroundColor: "#10251E", borderWidth: 1, borderColor: "#146343", borderBottomRightRadius: 4 },
  assistantBubble: { alignSelf: "flex-start", backgroundColor: "#0D1517", borderWidth: 1, borderColor: "#1B3434", borderBottomLeftRadius: 4 },
  messageRole: { color: BLUE, fontSize: 8, fontWeight: "900", letterSpacing: 1.5 },
  messageText: { color: WHITE, fontSize: 14, lineHeight: 21 },
  loadingBubble: { flexDirection: "row", alignItems: "center" },
  loadingText: { color: MUTED, fontSize: 11 },
  errorText: { color: "#FF8585", fontSize: 11, paddingHorizontal: 8 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 9, borderWidth: 1, borderColor: "#245044", borderRadius: 18, padding: 8, backgroundColor: "#0A1112", marginTop: 8 },
  input: { flex: 1, color: WHITE, fontSize: 14, maxHeight: 110, minHeight: 42, paddingHorizontal: 9, paddingTop: 11, paddingBottom: 8 },
  sendButton: { width: 42, height: 42, borderRadius: 13, backgroundColor: GREEN, alignItems: "center", justifyContent: "center" },
  sendDisabled: { opacity: 0.35 },
  sendText: { color: BG, fontSize: 19, fontWeight: "900" },
  adultModeButton: { alignSelf: "flex-start", borderWidth: 1, borderColor: "#146343", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginTop: 15 },
  adultModeButtonText: { color: GREEN, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  ageGateOverlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.88)", justifyContent: "center", padding: 20 },
  ageGateCard: { backgroundColor: "#0D1517", borderColor: "#146343", borderWidth: 1, borderRadius: 22, padding: 20, gap: 13 },
  ageGateEyebrow: { color: BLUE, fontSize: 9, fontWeight: "900", letterSpacing: 1.4 },
  ageGateTitle: { color: WHITE, fontSize: 23, fontWeight: "800" },
  ageGateCopy: { color: MUTED, fontSize: 13, lineHeight: 20 },
  ageGateInput: { color: WHITE, borderWidth: 1, borderColor: "#245044", borderRadius: 12, padding: 13, fontSize: 15 },
  ageGateError: { color: "#FF8585", fontSize: 12 },
  ageGateNote: { color: "#A8B5B2", fontSize: 10, lineHeight: 15 },
  ageGateContinue: { backgroundColor: GREEN, borderRadius: 12, padding: 14, alignItems: "center" },
  ageGateContinueText: { color: BG, fontSize: 11, fontWeight: "900", letterSpacing: 0.7 },
  ageGateCancel: { color: MUTED, textAlign: "center", padding: 7, fontSize: 12 },
  footer: { color: "#52615E", textAlign: "center", fontSize: 7, letterSpacing: 1.2, marginTop: 9, marginBottom: 3 },
});
