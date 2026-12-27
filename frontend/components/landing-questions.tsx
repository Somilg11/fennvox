"use client";
import { useState } from "react";

const questions = [
  {
    question: "Does a worker need an account or an app?",
    answer: "No. The worker opens the company link in a phone browser, types a name and phone number once, and presses Start call. There is nothing to install and no login.",
  },
  {
    question: "Which languages can workers speak?",
    answer: "English, Hindi and Hinglish with Sarvam speech. Hinglish callers hear replies in Hindi. The local speech option supports English only.",
  },
  {
    question: "Who can mark a ticket done?",
    answer: "Only an admin who has signed in. Everyone else can read the board, but cannot change it. Each finished ticket shows who closed it and when.",
  },
  {
    question: "Can workers call a phone number instead?",
    answer: "Not yet. Today the call happens in the browser. A phone number for each company is planned, and it will raise tickets on the same board.",
  },
  {
    question: "What happens to my name and phone number?",
    answer: "Your name shows on the ticket board. Your phone number is shown only to your company’s admins, so they can call you back.",
  },
  {
    question: "Does it know my machines?",
    answer: "Yes, once an admin adds them, one by one or from an Excel or CSV list. Give the model and a few notes, or its manual as a PDF or photo, and Sarvam drafts what the machine does, what usually breaks and how to use it. The admin checks the steps first. After that a worker can ask things like how to set the timer and get an answer, with no ticket.",
  },
  {
    question: "Can everyone read the tickets?",
    answer: "Yes. Each reader of the ticket board picks English, Hindi or one of nine other Indian languages. The words as they were reported stay below the translation, because a translation can be wrong.",
  },
  {
    question: "What do I need to run it?",
    answer: "A Mac or Linux computer with Python 3.11 and Node.js 22, plus a Sarvam API key for the quickest setup. Phones also need a secure web address that starts with https.",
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
