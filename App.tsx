import React, { useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from "react-native";
import { StatusBar } from "expo-status-bar";

const GREEN = "#00FF9C";
const BLUE = "#00E5FF";
const WHITE = "#F5FFFF";
const MUTED = "#8DA3A0";
const BG = "#050709";

export default function App() {
  const [listening, setListening] = useState(false);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>ZAYRON <Text style={styles.brandAccent}>AI</Text></Text>
            <Text style={styles.subBrand}>PERSONAL INTELLIGENCE</Text>
          </View>
          <View style={styles.onlinePill}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineText}>ONLINE</Text>
          </View>
        </View>

        <View style={styles.hero}>
          <View style={styles.orbOuter}>
            <View style={styles.orbMiddle}>
              <View style={styles.orbInner}>
                <Text style={styles.orbLetter}>Z</Text>
              </View>
            </View>
          </View>
          <Text style={styles.greeting}>Hello. I'm <Text style={styles.green}>ZAYRON.</Text></Text>
          <Text style={styles.description}>Your personal intelligent assistant.</Text>
          <Text style={styles.statusLine}>READY WHEN YOU ARE</Text>
        </View>

        <Pressable
          style={[styles.voiceButton, listening && styles.voiceButtonActive]}
          onPress={() => setListening((value) => !value)}
        >
          <Text style={styles.voiceIcon}>{listening ? "■" : "◉"}</Text>
          <Text style={styles.voiceLabel}>{listening ? "TAP TO STOP" : "TAP TO SPEAK"}</Text>
        </Pressable>
        <Text style={styles.note}>VOICE INTERFACE PREVIEW · MICROPHONE NOT CONNECTED YET</Text>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>YOUR ASSISTANT</Text>
          <Text style={styles.sectionHint}>CORE MODULES</Text>
        </View>
        <View style={styles.grid}>
          <Module title="AI BRAIN" detail="Intelligence engine" symbol="✧" color={GREEN} />
          <Module title="VOICE" detail="Talk naturally" symbol="◉" color={BLUE} />
          <Module title="MEMORY" detail="Personal context" symbol="⌁" color={BLUE} />
          <Module title="AUTOMATION" detail="Tasks & actions" symbol="⟡" color={GREEN} />
        </View>
        <Text style={styles.footer}>ZAYRON AI  ·  BUILT FOR WHAT'S NEXT</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Module({ title, detail, symbol, color }: {
  title: string;
  detail: string;
  symbol: string;
  color: string;
}) {
  return (
    <View style={styles.module}>
      <Text style={[styles.moduleSymbol, { color }]}>{symbol}</Text>
      <Text style={styles.moduleTitle}>{title}</Text>
      <Text style={styles.moduleDetail}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  container: { paddingHorizontal: 22, paddingTop: 18, paddingBottom: 34 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { color: WHITE, fontSize: 22, fontWeight: "900", letterSpacing: 2 },
  brandAccent: { color: GREEN },
  subBrand: { color: MUTED, fontSize: 9, letterSpacing: 2.4, marginTop: 4 },
  onlinePill: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: "#14523D", paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20 },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: GREEN },
  onlineText: { color: GREEN, fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
  hero: { alignItems: "center", marginTop: 58 },
  orbOuter: { width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: "#087A55", alignItems: "center", justifyContent: "center", shadowColor: GREEN, shadowOpacity: 0.45, shadowRadius: 28, elevation: 12 },
  orbMiddle: { width: 158, height: 158, borderRadius: 79, borderWidth: 1, borderColor: "#087F8C", alignItems: "center", justifyContent: "center" },
  orbInner: { width: 122, height: 122, borderRadius: 61, backgroundColor: "#0A211B", borderWidth: 1.5, borderColor: GREEN, alignItems: "center", justifyContent: "center" },
  orbLetter: { color: GREEN, fontSize: 68, fontWeight: "200", textShadowColor: GREEN, textShadowRadius: 18 },
  greeting: { color: WHITE, fontSize: 23, fontWeight: "600", marginTop: 30 },
  green: { color: GREEN, fontWeight: "900" },
  description: { color: MUTED, fontSize: 13, marginTop: 9 },
  statusLine: { color: BLUE, fontSize: 9, letterSpacing: 2.3, marginTop: 17, fontWeight: "700" },
  voiceButton: { marginTop: 34, height: 58, borderRadius: 18, borderWidth: 1, borderColor: GREEN, backgroundColor: "#082018", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 12 },
  voiceButtonActive: { borderColor: BLUE, backgroundColor: "#071C20" },
  voiceIcon: { color: GREEN, fontSize: 18 },
  voiceLabel: { color: WHITE, fontSize: 12, fontWeight: "800", letterSpacing: 2 },
  note: { color: "#657A76", fontSize: 8, letterSpacing: 1, textAlign: "center", marginTop: 10 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 42, marginBottom: 15 },
  sectionTitle: { color: WHITE, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  sectionHint: { color: MUTED, fontSize: 8, letterSpacing: 1.2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  module: { width: "48%", minHeight: 112, flexGrow: 1, backgroundColor: "#0A1112", borderWidth: 1, borderColor: "#172A28", borderRadius: 16, padding: 15 },
  moduleSymbol: { fontSize: 23, marginBottom: 10 },
  moduleTitle: { color: WHITE, fontSize: 10, fontWeight: "900", letterSpacing: 1.1 },
  moduleDetail: { color: MUTED, fontSize: 10, marginTop: 5 },
  footer: { color: "#52615E", textAlign: "center", fontSize: 8, letterSpacing: 1.7, marginTop: 30 },
});