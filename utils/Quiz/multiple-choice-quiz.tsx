'use client'

// Save as: utils/Quiz/multiple-choice-quiz.tsx (MENGGANTIKAN versi lama)
//
// Modul pilihan ganda universal. Tetap TIDAK tahu soal Supabase, penilaian,
// atau routing: ia menampilkan soal, mengumpulkan jawaban, lalu memanggil
// onFinish(answers).
//
// Dua layout:
//   layout="wizard" (default) : satu soal per layar. Perilaku lama, dipakai
//                               onboarding. TIDAK berubah.
//   layout="list"             : semua soal dalam satu halaman, tombol kirim
//                               aktif setelah semua soal terjawab.
//
// Mode review (hanya layout list): beri prop `review` setelah jawaban
// dinilai oleh pemanggil. Pilihan dikunci, jawaban benar/salah ditandai, dan
// penjelasan ditampilkan di bawah tiap soal. Kunci jawaban datang dari
// pemanggil, komponen ini tidak pernah menghitung benar/salah sendiri.
//
// Komponen ini generik: soal cukup punya id, question_text, dan quiz_options
// (id, option_text, order_index). QuizQuestion lama otomatis cocok.

import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { PrimaryButton, ProgressBar } from '@/app/ui'
import type { AnswerMap, QuizQuestion } from './types'

type Layout = 'wizard' | 'list'

export interface ChoiceQuestion {
  id: string
  question_text: string
  quiz_options: { id: string; option_text: string; order_index: number }[]
}

export interface ChoiceReview {
  correctOptionId: string
  explanation?: string | null
}

/** questionId -> kunci + penjelasan. Diisi pemanggil setelah penilaian. */
export type ReviewMap = Record<string, ChoiceReview>

// Keadaan visual satu pilihan jawaban, dipakai bersama oleh layout wizard dan
// list. Kelas ditulis utuh (tidak dirakit dari string) supaya terdeteksi
// saat build.
const OPTION = {
  idle: 'border-line text-fg-soft hover:border-muted',
  selected: 'border-accent bg-accent/10 text-accent',
  correct: 'border-ok bg-ok/10 text-ok',
  wrong: 'border-danger bg-danger/10 text-danger',
  dim: 'border-line text-muted',
} as const

// ---------------------------------------------------------------------------
// Render markdown untuk teks soal, opsi, dan penjelasan.
// question_text boleh berisi blok kode berpagar (```bahasa) dan kode inline
// (`kode`). Opsi dan penjelasan hanya menerima format inline, karena opsi
// berada di dalam <button> (tidak boleh memuat <p> atau <pre>).
// ---------------------------------------------------------------------------

const INLINE_CODE =
  'rounded bg-surface px-1.5 py-0.5 font-mono text-[0.85em] text-accent'

// react-markdown menyertakan prop `node` pada komponen kustom. Dibuang di sini
// supaya tidak ikut tertulis sebagai atribut di elemen DOM.
type Md<T extends keyof React.JSX.IntrinsicElements> = React.ComponentProps<T> & {
  node?: unknown
}

const questionComponents = {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  p: ({ node, ...props }: Md<'p'>) => (
    <p className="mb-3 whitespace-pre-line last:mb-0" {...props} />
  ),
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  code: ({ node, ...props }: Md<'code'>) => <code className={INLINE_CODE} {...props} />,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  pre: ({ node, ...props }: Md<'pre'>) => (
    <pre
      className="my-3 overflow-x-auto rounded-md border border-line bg-surface p-4 font-mono text-xs font-normal leading-relaxed text-fg-soft [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-xs [&_code]:text-fg-soft"
      {...props}
    />
  ),
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  strong: ({ node, ...props }: Md<'strong'>) => (
    <strong className="font-semibold text-fg" {...props} />
  ),
}

const inlineComponents = {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  p: ({ node, ...props }: Md<'span'>) => <span {...props} />,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  code: ({ node, ...props }: Md<'code'>) => <code className={INLINE_CODE} {...props} />,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  strong: ({ node, ...props }: Md<'strong'>) => <strong {...props} />,
}

/** Soal lengkap: paragraf + blok kode. */
function QuestionText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={questionComponents}>
        {text}
      </ReactMarkdown>
    </div>
  )
}

/** Teks satu baris (opsi, penjelasan): hanya kode inline, tanpa elemen blok. */
function InlineMd({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      allowedElements={['p', 'code', 'strong', 'em']}
      unwrapDisallowed
      components={inlineComponents}
    >
      {text}
    </ReactMarkdown>
  )
}

/** Versi teks polos untuk aria-label: buang pagar kode dan backtick. */
function plainText(text: string): string {
  return text
    .replace(/```[^\n]*\n([\s\S]*?)```/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface MultipleChoiceQuizProps<Q extends ChoiceQuestion = QuizQuestion> {
  /** Soal sudah terurut (dan sudah diacak/dipilih bila perlu) oleh pemanggil. */
  questions: Q[]
  /** Dipanggil sekali saat user menekan tombol kirim / tombol di soal terakhir. */
  onFinish: (answers: AnswerMap) => void | Promise<void>
  /** Default 'wizard'. */
  layout?: Layout
  /** Label tombol akhir. Default: "Selesai" (wizard) / "Kirim jawaban" (list). */
  finishLabel?: string
  /** [wizard] Label teks kecil di kanan atas, mis. "minat topik". Opsional. */
  questionTag?: (question: Q) => string | null
  /** [wizard] Boleh kembali ke soal sebelumnya? Default: true. */
  allowBack?: boolean
  /** Jawaban awal (mis. untuk melanjutkan sesi). */
  initialAnswers?: AnswerMap
  /** Pesan galat dari pemanggil, ditampilkan di bawah tombol. */
  errorMessage?: string | null
  /** [list] Kunci + penjelasan per soal. Bila ada, kuis masuk mode review. */
  review?: ReviewMap | null
  /** [list] Dipanggil setiap jawaban berubah; dipakai pemanggil untuk auto-submit (mis. waktu habis). */
  onAnswersChange?: (answers: AnswerMap) => void
  /** [list] Kunci pilihan dari luar (mis. waktu habis atau sedang mengirim). */
  locked?: boolean
}

export default function MultipleChoiceQuiz<Q extends ChoiceQuestion = QuizQuestion>(
  props: MultipleChoiceQuizProps<Q>
) {
  return props.layout === 'list' ? <QuizList {...props} /> : <QuizWizard {...props} />
}

// ===========================================================================
// Layout wizard (perilaku lama, tidak diubah)
// ===========================================================================

function QuizWizard<Q extends ChoiceQuestion>({
  questions,
  onFinish,
  finishLabel = 'Selesai',
  questionTag,
  allowBack = true,
  initialAnswers,
  errorMessage,
}: MultipleChoiceQuizProps<Q>) {
  const [answers, setAnswers] = useState<AnswerMap>(initialAnswers ?? {})
  const [stepIndex, setStepIndex] = useState(0)
  const [submitting, setSubmitting] = useState(false)

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-bg p-8 text-center text-sm text-muted">
        Belum ada soal yang tersedia.
      </div>
    )
  }

  const total = questions.length
  const question = questions[stepIndex]
  const isLast = stepIndex === total - 1
  const answered = Boolean(answers[question.id])
  const progressPct = ((stepIndex + 1) / total) * 100
  const tag = questionTag?.(question) ?? null
  const options = [...question.quiz_options].sort((a, b) => a.order_index - b.order_index)

  function select(optionId: string) {
    setAnswers((prev) => ({ ...prev, [question.id]: optionId }))
  }

  async function next() {
    if (!answered || submitting) return
    if (!isLast) {
      setStepIndex((i) => i + 1)
      return
    }
    setSubmitting(true)
    try {
      await onFinish(answers)
    } finally {
      // Kalau pemanggil pindah halaman, komponen ini sudah unmount dan
      // setState diabaikan; kalau gagal, tombol aktif lagi untuk coba ulang.
      setSubmitting(false)
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between font-mono text-xs text-muted">
        <span>
          Q {String(stepIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </span>
        {tag && <span>{tag}</span>}
      </div>

      <ProgressBar
        className="mb-6"
        percent={progressPct}
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={stepIndex + 1}
      />

      <div className="rounded-2xl border border-line bg-bg p-8">
        <QuestionText text={question.question_text} className="text-lg font-medium text-fg" />

        <div className="mt-6 space-y-3" role="radiogroup" aria-label={plainText(question.question_text)}>
          {options.map((opt) => {
            const selected = answers[question.id] === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => select(opt.id)}
                className={`w-full rounded-lg border px-4 py-3 text-left text-sm transition ${
                  selected ? OPTION.selected : OPTION.idle
                }`}
              >
                <InlineMd text={opt.option_text} />
              </button>
            )
          })}
        </div>

        {errorMessage && <p className="mt-4 text-sm text-danger">{errorMessage}</p>}

        <div className="mt-8 flex justify-between">
          {allowBack ? (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              disabled={stepIndex === 0 || submitting}
              className="rounded-lg px-4 py-2 text-sm text-muted disabled:opacity-30"
            >
              Kembali
            </button>
          ) : (
            <span />
          )}
          <PrimaryButton
            type="button"
            size="lg"
            onClick={next}
            disabled={!answered || submitting}
            className="disabled:cursor-not-allowed disabled:opacity-30"
          >
            {isLast ? (submitting ? 'Menyimpan…' : finishLabel) : 'Lanjut'}
          </PrimaryButton>
        </div>
      </div>
    </div>
  )
}

// ===========================================================================
// Layout list: semua soal satu halaman, dengan mode review
// ===========================================================================

function QuizList<Q extends ChoiceQuestion>({
  questions,
  onFinish,
  finishLabel = 'Kirim jawaban',
  initialAnswers,
  errorMessage,
  review,
  onAnswersChange,
  locked: lockedProp,
}: MultipleChoiceQuizProps<Q>) {
  const [answers, setAnswers] = useState<AnswerMap>(initialAnswers ?? {})
  const [submitting, setSubmitting] = useState(false)

  if (questions.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-bg p-8 text-center text-sm text-muted">
        Belum ada soal yang tersedia.
      </div>
    )
  }

  const total = questions.length
  const answeredCount = questions.filter((q) => answers[q.id]).length
  const allAnswered = answeredCount === total
  const reviewing = Boolean(review)
  const locked = reviewing || submitting || Boolean(lockedProp)

  function select(questionId: string, optionId: string) {
    if (locked) return
    const next = { ...answers, [questionId]: optionId }
    setAnswers(next)
    onAnswersChange?.(next)
  }

  async function submit() {
    if (!allAnswered || locked) return
    setSubmitting(true)
    try {
      await onFinish(answers)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div>
      <ol className="space-y-6">
        {questions.map((question, qi) => {
          const options = [...question.quiz_options].sort((a, b) => a.order_index - b.order_index)
          const r = review?.[question.id]
          const chosenId = answers[question.id]
          const isCorrect = r ? chosenId === r.correctOptionId : false

          return (
            <li key={question.id} className="rounded-lg border border-line bg-bg p-6">
              <div className="flex gap-4">
                <span className="pt-0.5 font-mono text-sm text-muted">{qi + 1}.</span>
                <div className="min-w-0 flex-1">
                  <QuestionText
                    text={question.question_text}
                    className="text-base font-medium leading-relaxed text-fg"
                  />

                  <div
                    className="mt-4 space-y-2"
                    role="radiogroup"
                    aria-label={plainText(question.question_text)}
                  >
                    {options.map((opt) => {
                      const selected = chosenId === opt.id
                      let cls: string
                      let marker: string | null = null

                      if (r) {
                        if (opt.id === r.correctOptionId) {
                          cls = OPTION.correct
                          marker = 'Jawaban benar'
                        } else if (selected) {
                          cls = OPTION.wrong
                          marker = 'Jawabanmu'
                        } else {
                          cls = OPTION.dim
                        }
                      } else {
                        cls = selected ? OPTION.selected : OPTION.idle
                      }

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={locked}
                          onClick={() => select(question.id, opt.id)}
                          className={`w-full rounded-md border px-4 py-3 text-left text-sm leading-relaxed transition disabled:cursor-default ${cls}`}
                        >
                          <span className="block"><InlineMd text={opt.option_text} /></span>
                          {marker && (
                            <span className="mt-1 block text-xs font-medium">{marker}</span>
                          )}
                        </button>
                      )
                    })}
                  </div>

                  {r && (
                    <div className="mt-4 rounded-md border border-line bg-surface px-4 py-3 text-sm leading-relaxed text-fg-soft">
                      <p className="font-medium">{isCorrect ? 'Benar.' : 'Belum tepat.'}</p>
                      {r.explanation && (
                        <p className="mt-1">
                          <InlineMd text={r.explanation} />
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      {!reviewing && (
        <div
          className="sticky bottom-4 mt-8 flex items-center justify-between gap-4 rounded-lg border border-line bg-bg px-5 py-3"
        >
          <div className="flex-1">
            <p className="text-xs text-muted">
              Terjawab {answeredCount} dari {total}
            </p>
            <ProgressBar
              className="mt-2"
              percent={(answeredCount / total) * 100}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={answeredCount}
            />
          </div>
          <PrimaryButton
            type="button"
            size="lg"
            onClick={submit}
            disabled={!allAnswered || locked}
            className="disabled:cursor-not-allowed disabled:opacity-30"
          >
            {submitting ? 'Menilai…' : finishLabel}
          </PrimaryButton>
        </div>
      )}

      {errorMessage && !reviewing && (
        <p className="mt-4 text-sm text-danger">{errorMessage}</p>
      )}
    </div>
  )
}