/**
 * An issue quiz. The answer key stays on the server: the app sends the chosen
 * option ids and shows the result it gets back. Nothing is stored.
 */
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import type { Quiz, QuizResult } from "@/api/magazine-types";
import { Body, Button, Notice } from "@/components/ui";
import { colors, fonts, hitSize, radius, space, type } from "@/theme";
import { Sheet } from "./sheet";

export function QuizSheet({ quiz, onClose, reduceMotion }: { quiz: Quiz | null; onClose: () => void; reduceMotion?: boolean }) {
  return (
    <Sheet visible={quiz !== null} title={quiz?.title ?? "Test"} onClose={onClose} reduceMotion={reduceMotion}>
      {quiz ? <QuizBody key={quiz.id} quiz={quiz} /> : null}
    </Sheet>
  );
}

function QuizBody({ quiz }: { quiz: Quiz }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const submit = useMutation({
    mutationFn: async () => (await api<{ result: QuizResult }>(`/magazine/quizzes/${quiz.id}/answer`, { method: "POST", body: { answers } })).result,
  });
  const result = submit.data ?? null;
  const marks = result?.kind === "knowledge" ? new Map(result.answers.map((answer) => [answer.questionId, answer])) : null;

  return (
    <View style={{ gap: space.lg }}>
      {quiz.intro ? <Body>{quiz.intro}</Body> : null}
      {quiz.questions.map((question, index) => {
        const mark = marks?.get(question.id);
        return (
          <View key={question.id} style={{ gap: space.sm }} accessibilityRole="radiogroup" accessibilityLabel={question.text}>
            <Text style={type.heading}>
              {index + 1}. {question.text}
            </Text>
            {question.options.map((option) => {
              const chosen = answers[question.id] === option.id;
              const isCorrect = mark?.correctId === option.id;
              const isWrongChoice = mark && chosen && !mark.isCorrect;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: chosen, disabled: !!result }}
                  accessibilityLabel={`${option.text}${isCorrect ? ", doğru cevap" : ""}${isWrongChoice ? ", yanlış" : ""}`}
                  disabled={!!result || submit.isPending}
                  onPress={() => setAnswers((current) => ({ ...current, [question.id]: option.id }))}
                  style={[
                    styles.option,
                    chosen && styles.optionChosen,
                    isCorrect && { borderColor: colors.success, borderWidth: 2 },
                    isWrongChoice && { borderColor: colors.danger, borderWidth: 2 },
                  ]}
                >
                  <Text style={[styles.optionText, chosen && !result && { color: colors.onAccent }]}>
                    {/* A text mark too, so colour is never the only signal */}
                    {isCorrect ? "✓ " : isWrongChoice ? "✗ " : ""}
                    {option.text}
                  </Text>
                </Pressable>
              );
            })}
            {mark?.explanation ? <Body muted>{mark.explanation}</Body> : null}
          </View>
        );
      })}

      {submit.isError ? <Notice tone="danger">{errorMessage(submit.error)}</Notice> : null}

      {result ? (
        <View accessibilityLiveRegion="polite" style={styles.result}>
          {result.kind === "knowledge" ? (
            <Text style={type.title}>
              {result.total} sorudan {result.correctCount} doğru
            </Text>
          ) : result.outcome ? (
            <>
              <Text style={type.title}>{result.outcome.title}</Text>
              {result.outcome.body ? <Body>{result.outcome.body}</Body> : null}
            </>
          ) : (
            <Body>Sonuç hesaplanamadı.</Body>
          )}
          <Button
            label="Yeniden çöz"
            variant="secondary"
            onPress={() => {
              setAnswers({});
              submit.reset();
            }}
          />
        </View>
      ) : (
        <Button
          label="Sonucu gör"
          loading={submit.isPending}
          disabled={Object.keys(answers).length === 0}
          onPress={() => submit.mutate()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: hitSize,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  optionChosen: { backgroundColor: colors.accent, borderColor: colors.accent },
  optionText: { fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  result: { gap: space.md, padding: space.md, backgroundColor: colors.surface, borderRadius: radius.md },
});
