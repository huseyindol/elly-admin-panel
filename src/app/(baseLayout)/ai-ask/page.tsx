import { AiAskClient } from './_components/AiAskClient'

export const metadata = {
  title: 'İçeriğe Sor',
}

export default function AiAskPage() {
  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          İçeriğe Sor
        </h1>
        <p className="text-sm text-gray-500 dark:text-slate-400">
          Yazılarınız hakkında soru sorun; yapay zekâ yalnızca ilgili yazılara
          dayanarak yanıt verir ve kaynaklarını gösterir.
        </p>
      </header>

      <AiAskClient />
    </div>
  )
}
