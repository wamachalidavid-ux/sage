import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LEGAL_DOCUMENTS, LegalDocumentSlug } from "@/constants/legalDocuments";
import { useColors } from "@/hooks/useColors";

function getDocument(slug: string | string[] | undefined) {
  const value = Array.isArray(slug) ? slug[0] : slug;
  if (!value) return null;
  return LEGAL_DOCUMENTS[value as LegalDocumentSlug] ?? null;
}

export default function LegalDocumentScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const doc = getDocument(slug);
  const topPad = Platform.OS === "web" ? 20 : insets.top + 16;
  const bottomPad = Platform.OS === "web" ? 24 : insets.bottom + 24;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad, borderBottomColor: colors.border }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
          Legal
        </Text>
        <View style={{ width: 22 }} />
      </View>

      {!doc ? (
        <View style={styles.emptyState}>
          <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            Document not found
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.title, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
            {doc.title}
          </Text>
          <Text style={[styles.updated, { color: colors.primary, fontFamily: "Inter_500Medium" }]}>
            Updated {doc.updatedAt}
          </Text>
          <Text style={[styles.intro, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            {doc.intro}
          </Text>

          {doc.sections.map((section) => (
            <View
              key={section.title}
              style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                {section.title}
              </Text>
              {section.paragraphs.map((paragraph, index) => (
                <Text
                  key={`${section.title}-${index}`}
                  style={[styles.paragraph, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}
                >
                  {paragraph}
                </Text>
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: 18 },
  content: { paddingHorizontal: 20, paddingTop: 20, gap: 14 },
  title: { fontSize: 24 },
  updated: { fontSize: 13 },
  intro: { fontSize: 15, lineHeight: 23, marginBottom: 4 },
  section: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 10,
  },
  sectionTitle: { fontSize: 16 },
  paragraph: { fontSize: 14, lineHeight: 22 },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  emptyTitle: { fontSize: 18 },
});
