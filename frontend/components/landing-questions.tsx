"use client";
import { useState } from "react";

const questions = [
  {
    question: "What do I need to run it?",
    answer: "A Mac or Linux computer with Python 3.11 and Node.js 22, plus a Sarvam API key for the quickest setup. The local speech pipeline is available if you prefer to transcribe on your own machine.",
  },
  {
    question: "Which languages can I speak?",
    answer: "English, Hindi and Hinglish with Sarvam speech. The local speech pipeline supports English only. You choose the language before a session starts.",
  },
  {
    question: "Can I use it without a microphone?",
    answer: "Yes. Start a text session and type your report. The agent, the checks and the confirmation step are the same, and replies are still spoken aloud.",
  },
  {
    question: "Does it connect to my real equipment?",
    answer: "Not yet. This release works with four synthetic machines and creates local example tickets, so you can test the whole workflow safely.",
  },
  {
    question: "Can agents I build create tickets?",
    answer: "No. Your own agents answer questions from the knowledge you review. Only the built-in warehouse agent can prepare a ticket, and only you can confirm it.",
  },
  {
    question: "Can my whole team use one installation?",
    answer: "Not in this release. It is a single workspace on one computer. Shared hosting needs sign-in, encryption and separate data for each team first.",
  },
];

/** One answer open at a time. Answers stay in the document so height can animate. */
export function LandingQuestions() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section id="questions" className="product-container landing-questions" aria-labelledby="questions-title">
      <h2 id="questions-title">
        Fair{" "}
        <br />
        questions.
      </h2>
      <div>
        {questions.map(({ question, answer }, index) => (
          <div className="question" key={question} data-open={open === index}>
            <h3>
              <button
                type="button"
                id={`question-${index}`}
                aria-expanded={open === index}
                aria-controls={`answer-${index}`}
                onClick={() => setOpen(open === index ? null : index)}
              >
                <span>{question}</span>
                <i aria-hidden="true" />
              </button>
            </h3>
            <div className="answer" id={`answer-${index}`} role="region" aria-labelledby={`question-${index}`} inert={open !== index}>
              <p>{answer}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
