import Card from './Card'

type Props = { title: string; phase: number; items: string[] }

export default function Placeholder({ title, phase, items }: Props) {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-bordeaux-800">{title}</h1>
      <Card>
        <p className="mb-3 inline-block rounded-full bg-bordeaux-100 px-3 py-1 text-sm font-medium text-bordeaux-700">
          Kommt in Phase {phase}
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sand-700">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
