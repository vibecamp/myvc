type Props = { questions: readonly string[]; answers: readonly string[] }

export default function Answers({ questions, answers }: Props) {
    return questions.map((question, index) => (
        <section key={question} className='response-answer'>
            <h2>{question}</h2>
            <p className='preserve-lines'>{answers[index]}</p>
        </section>
    ))
}
