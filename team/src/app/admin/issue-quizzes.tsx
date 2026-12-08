/**
 * Sayı testleri (D-240, D-300): knowledge quizzes with one right answer,
 * scored quizzes with result bands, persona quizzes with the most chosen
 * result. The whole quiz travels as one JSON field, as on the web; the panel
 * checks it against its quiz schema and lists what is still missing.
 */
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Body, Button, Card, Notice, TextField } from "@/components/ui";
import { ActionButton, ActionFeedback, ActionForm, Choice, Expander, Section, StatusBadge, ViewScreen } from "@/components/kit";
import { useTeamAction, useView } from "@/lib/team";
import { colors, radius, space, type } from "@/theme";

type Kind = "knowledge" | "scored" | "persona";
type Option = { id: string; text: string; correct?: boolean; points?: number; outcomeId?: string };
type Question = { id: string; text: string; explanation?: string | null; options: Option[] };
type Outcome = { id: string; title: string; body?: string | null; min: number; max: number };
type Quiz = { id: string; kind: Kind; title: string; intro: string | null; questions: Question[]; outcomes: Outcome[]; problems: string[]; author: { id: string; displayName: string; email: string } | null };
type QuizzesData = { issue: { id: string; number: number; title: string }; quizzes: Quiz[] };

const KIND_OPTIONS: { value: Kind; label: string }[] = [
  { value: "knowledge", label: "Bilgi testi (doğru cevaplı)" },
  { value: "scored", label: "Eğlence testi (puan aralıklı)" },
  { value: "persona", label: "Kişilik testi (en çok seçilen sonuç)" },
];

let counter = 0;
const newId = () => `q${Date.now().toString(36)}${(counter += 1).toString(36)}`;

function blankOption(kind: Kind, first = false): Option {
  const base = { id: newId(), text: "" };
  if (kind === "knowledge") return { ...base, correct: first };
  if (kind === "scored") return { ...base, points: 0 };
  return base;
}

function blankQuestion(kind: Kind): Question {
  return { id: newId(), text: "", explanation: null, options: [blankOption(kind, true), blankOption(kind)] };
}

export default function IssueQuizzesScreen() {
  const params = useLocalSearchParams<{ issueId?: string }>();
  const query = useView<QuizzesData>("admin.issueQuizzes", { issueId: params.issueId }, { enabled: !!params.issueId });
  if (!params.issueId) {
    return (
      <>
        <Stack.Screen options={{ title: "Testler" }} />
        <Notice tone="warning">Sayı seçilmedi.</Notice>
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: "Testler" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Stack.Screen options={{ title: `Sayı ${data.issue.number} · testler` }} />
            <Body muted>Doğru cevaplı bilgi testi, puan aralıklı eğlence testi veya en çok seçilen sonucu gösteren kişilik testi hazırlayın; sayfalara etkileşim alanından bağlayın.</Body>
            <Pressable accessibilityRole="link" onPress={() => router.push(`/admin/issue-pages?issueId=${data.issue.id}`)}>
              <Text style={[type.body, { color: colors.wine, textDecorationLine: "underline" }]}>← Sayfalar</Text>
            </Pressable>
            {data.quizzes.length === 0 ? <Body muted>Bu sayıda henüz test yok. Aşağıdan ilk testi oluşturun.</Body> : null}
            {data.quizzes.map((quiz) => (
              <QuizCard key={quiz.id} quiz={quiz} issueId={data.issue.id} />
            ))}
            <Expander title="Yeni test">
              <QuizEditor issueId={data.issue.id} quiz={null} />
            </Expander>
          </>
        )}
      </ViewScreen>
    </>
  );
}

function QuizCard({ quiz, issueId }: { quiz: Quiz; issueId: string }) {
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={type.heading}>{quiz.title}</Text>
      <Text style={type.meta}>{KIND_OPTIONS.find((option) => option.value === quiz.kind)?.label ?? quiz.kind}</Text>
      {quiz.problems.length === 0 ? (
        <StatusBadge label="Hazır" tone="good" />
      ) : (
        <Notice tone="warning" title={`${quiz.problems.length} eksik`}>
          {quiz.problems.join("\n")}
        </Notice>
      )}
      <ActionForm
        key={quiz.author?.email ?? "none"}
        action="quizzes.setQuizAuthor"
        hidden={{ quizId: quiz.id, issueId }}
        initial={{ authorEmail: quiz.author?.email ?? "" }}
        fields={[
          {
            name: "authorEmail",
            label: "Eser sahibi (hesabının e-postası)",
            kind: "email",
            max: 254,
            hint: quiz.author
              ? `${quiz.author.displayName} · ruhsat formu bu hesaba hazırlanır. Boş bırakıp kaydederseniz kaldırılır.`
              : "Testi bir katkı sağlayan yazdıysa girin: ruhsat formu onun hesabına hazırlanır.",
          },
        ]}
        submitLabel="Eser sahibini kaydet"
      />
      <Expander title={`Testi düzenle (${quiz.questions.length} soru)`}>
        <QuizEditor issueId={issueId} quiz={quiz} />
      </Expander>
      <ActionButton
        action="quizzes.removeQuiz"
        fields={{ quizId: quiz.id, issueId }}
        label="Testi kaldır"
        variant="danger"
        confirm={`"${quiz.title}" kaldırılsın mı? Bu teste bağlı alanların hedefi boşalır.`}
      />
    </Card>
  );
}

/** Numbers are typed as text so a minus sign or an empty box can be on the way to a value. */
const toInt = (raw: string) => {
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

function QuizEditor({ issueId, quiz }: { issueId: string; quiz: Quiz | null }) {
  const save = useTeamAction(quiz ? "quizzes.updateQuiz" : "quizzes.createQuiz");
  const [kind, setKind] = useState<Kind>(quiz?.kind ?? "knowledge");
  const [title, setTitle] = useState(quiz?.title ?? "");
  const [intro, setIntro] = useState(quiz?.intro ?? "");
  const [questions, setQuestions] = useState<Question[]>(quiz?.questions ?? []);
  const [outcomes, setOutcomes] = useState<Outcome[]>(quiz?.outcomes ?? []);
  // Typed numbers per option or outcome id, until they are sent
  const [numbers, setNumbers] = useState<Record<string, string>>(() => {
    const entries: [string, string][] = [];
    for (const question of quiz?.questions ?? []) for (const option of question.options) entries.push([option.id, String(option.points ?? 0)]);
    for (const outcome of quiz?.outcomes ?? []) entries.push([`${outcome.id}:min`, String(outcome.min)], [`${outcome.id}:max`, String(outcome.max)]);
    return Object.fromEntries(entries);
  });

  const updateQuestion = (id: string, change: (question: Question) => Question) => setQuestions((current) => current.map((question) => (question.id === id ? change(question) : question)));
  const updateOption = (questionId: string, optionId: string, change: (option: Option) => Option) =>
    updateQuestion(questionId, (question) => ({ ...question, options: question.options.map((option) => (option.id === optionId ? change(option) : option)) }));
  const moveQuestion = (index: number, to: number) =>
    setQuestions((current) => {
      if (to < 0 || to >= current.length) return current;
      const next = [...current];
      next.splice(to, 0, ...next.splice(index, 1));
      return next;
    });

  const range = questions.reduce(
    (sum, question) => {
      const values = question.options.map((option) => toInt(numbers[option.id] ?? "0"));
      return values.length ? { min: sum.min + Math.min(...values), max: sum.max + Math.max(...values) } : sum;
    },
    { min: 0, max: 0 },
  );

  const payload = () => ({
    kind,
    title,
    intro: intro.trim() === "" ? null : intro,
    // Empty rows are the residue of typing, not part of the quiz
    questions: questions
      .filter((question) => question.text.trim() !== "")
      .map((question) => ({
        id: question.id,
        text: question.text,
        explanation: question.explanation?.trim() ? question.explanation : null,
        options: question.options
          .filter((option) => option.text.trim() !== "")
          .map((option) => {
            const base = { id: option.id, text: option.text };
            if (kind === "knowledge") return { ...base, correct: option.correct === true };
            if (kind === "scored") return { ...base, points: toInt(numbers[option.id] ?? "0") };
            return option.outcomeId ? { ...base, outcomeId: option.outcomeId } : base;
          }),
      })),
    outcomes:
      kind === "knowledge"
        ? []
        : outcomes
            .filter((outcome) => outcome.title.trim() !== "")
            .map((outcome) => ({
              id: outcome.id,
              title: outcome.title,
              body: outcome.body?.trim() ? outcome.body : null,
              min: kind === "scored" ? toInt(numbers[`${outcome.id}:min`] ?? "0") : 0,
              max: kind === "scored" ? toInt(numbers[`${outcome.id}:max`] ?? "0") : 0,
            })),
  });

  const submit = async () => {
    const done = await save.run({ issueId, ...(quiz ? { quizId: quiz.id } : {}), quiz: JSON.stringify(payload()) });
    if (done && !quiz) {
      setTitle("");
      setIntro("");
      setQuestions([]);
      setOutcomes([]);
      setNumbers({});
    }
  };

  const outcomeOptions = outcomes.filter((outcome) => outcome.title.trim() !== "").map((outcome) => ({ value: outcome.id, label: outcome.title }));

  return (
    <View style={{ gap: space.md }}>
      <Choice label="Test türü" options={KIND_OPTIONS} value={kind} onChange={setKind} />
      <TextField label="Test başlığı" value={title} onChangeText={setTitle} counter={{ max: 200 }} />
      <TextField label="Kısa açıklama" hint="Testin ilk ekranında görünür." value={intro} onChangeText={setIntro} multiline counter={{ max: 1000 }} />

      <Section title={`Sorular (${questions.length})`}>
        {questions.map((question, index) => (
          <Card key={question.id} style={{ gap: space.sm, borderColor: colors.line, borderWidth: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <Text style={[type.heading, { flex: 1 }]}>{`${index + 1}. soru`}</Text>
              <SmallButton label="↑" accessibilityLabel="Yukarı taşı" disabled={index === 0} onPress={() => moveQuestion(index, index - 1)} />
              <SmallButton label="↓" accessibilityLabel="Aşağı taşı" disabled={index === questions.length - 1} onPress={() => moveQuestion(index, index + 1)} />
              <SmallButton label="✕" accessibilityLabel="Soruyu sil" onPress={() => setQuestions((current) => current.filter((entry) => entry.id !== question.id))} />
            </View>
            <TextField label="Soru" value={question.text} onChangeText={(text) => updateQuestion(question.id, (entry) => ({ ...entry, text }))} multiline counter={{ max: 600 }} />
            {question.options.map((option, optionIndex) => (
              <View key={option.id} style={{ gap: space.xs, paddingLeft: space.sm, borderLeftWidth: 2, borderLeftColor: colors.line }}>
                <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <TextField label={`Seçenek ${optionIndex + 1}`} value={option.text} onChangeText={(text) => updateOption(question.id, option.id, (entry) => ({ ...entry, text }))} counter={{ max: 300 }} />
                  </View>
                  {question.options.length > 2 ? (
                    <SmallButton
                      label="✕"
                      accessibilityLabel="Seçeneği sil"
                      onPress={() => updateQuestion(question.id, (entry) => ({ ...entry, options: entry.options.filter((item) => item.id !== option.id) }))}
                    />
                  ) : null}
                </View>
                {kind === "knowledge" ? (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: option.correct === true }}
                    onPress={() => updateQuestion(question.id, (entry) => ({ ...entry, options: entry.options.map((item) => ({ ...item, correct: item.id === option.id })) }))}
                    style={{ flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 36 }}
                  >
                    <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: option.correct ? colors.accent : colors.line, backgroundColor: option.correct ? colors.accent : "transparent" }} />
                    <Text style={type.small}>Doğru cevap</Text>
                  </Pressable>
                ) : kind === "scored" ? (
                  <TextField
                    label="Puan"
                    value={numbers[option.id] ?? "0"}
                    onChangeText={(text) => setNumbers((current) => ({ ...current, [option.id]: text }))}
                    keyboardType="numbers-and-punctuation"
                  />
                ) : (
                  <Choice label="Sonuç" options={outcomeOptions} value={option.outcomeId ?? null} onChange={(outcomeId) => updateOption(question.id, option.id, (entry) => ({ ...entry, outcomeId }))} />
                )}
              </View>
            ))}
            {question.options.length < 8 ? (
              <Button label="Seçenek ekle" variant="ghost" compact onPress={() => updateQuestion(question.id, (entry) => ({ ...entry, options: [...entry.options, blankOption(kind)] }))} />
            ) : null}
            {kind === "knowledge" ? (
              <TextField
                label="Cevap açıklaması (isteğe bağlı)"
                value={question.explanation ?? ""}
                onChangeText={(explanation) => updateQuestion(question.id, (entry) => ({ ...entry, explanation }))}
                multiline
                counter={{ max: 1000 }}
              />
            ) : null}
          </Card>
        ))}
        {questions.length < 40 ? <Button label="Soru ekle" variant="secondary" onPress={() => setQuestions((current) => [...current, blankQuestion(kind)])} /> : null}
      </Section>

      {kind !== "knowledge" ? (
        <Section title={kind === "scored" ? "Sonuç aralıkları" : "Sonuçlar"}>
          <Body muted>{kind === "scored" ? `Ulaşılabilir puan: ${range.min} – ${range.max}` : "En çok seçilen sonuç gösterilir; eşitlikte biri rastgele seçilir."}</Body>
          {outcomes.map((outcome) => (
            <Card key={outcome.id} style={{ gap: space.sm, borderColor: colors.line, borderWidth: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Sonuç başlığı"
                    value={outcome.title}
                    onChangeText={(text) => setOutcomes((current) => current.map((entry) => (entry.id === outcome.id ? { ...entry, title: text } : entry)))}
                    counter={{ max: 200 }}
                  />
                </View>
                <SmallButton
                  label="✕"
                  accessibilityLabel={kind === "scored" ? "Aralığı sil" : "Sonucu sil"}
                  onPress={() => setOutcomes((current) => current.filter((entry) => entry.id !== outcome.id))}
                />
              </View>
              {kind === "scored" ? (
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <TextField label="En az" value={numbers[`${outcome.id}:min`] ?? "0"} onChangeText={(text) => setNumbers((current) => ({ ...current, [`${outcome.id}:min`]: text }))} keyboardType="numbers-and-punctuation" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextField label="En çok" value={numbers[`${outcome.id}:max`] ?? "0"} onChangeText={(text) => setNumbers((current) => ({ ...current, [`${outcome.id}:max`]: text }))} keyboardType="numbers-and-punctuation" />
                  </View>
                </View>
              ) : null}
              <TextField
                label="Sonuç açıklaması"
                value={outcome.body ?? ""}
                onChangeText={(text) => setOutcomes((current) => current.map((entry) => (entry.id === outcome.id ? { ...entry, body: text } : entry)))}
                multiline
                counter={{ max: 1500 }}
              />
            </Card>
          ))}
          {outcomes.length < 12 ? (
            <Button
              label={kind === "scored" ? "Aralık ekle" : "Sonuç ekle"}
              variant="secondary"
              onPress={() => setOutcomes((current) => [...current, { id: newId(), title: "", body: null, min: 0, max: 0 }])}
            />
          ) : null}
        </Section>
      ) : null}

      <ActionFeedback error={save.error} message={save.message} />
      <Button label={quiz ? "Testi kaydet" : "Testi oluştur"} loading={save.pending} disabled={title.trim().length < 2} onPress={() => void submit()} />
    </View>
  );
}

function SmallButton({ label, accessibilityLabel, disabled, onPress }: { label: string; accessibilityLabel: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={{ minWidth: 36, minHeight: 36, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, opacity: disabled ? 0.3 : 1 }}
    >
      <Text style={type.heading}>{label}</Text>
    </Pressable>
  );
}
