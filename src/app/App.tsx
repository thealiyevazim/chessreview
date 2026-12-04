import { RouterProvider } from 'react-router-dom'
import { AnalysisProvider } from './providers/AnalysisProvider'
import { router } from './router'

export function App() {
  return (
    <AnalysisProvider>
      <RouterProvider router={router} />
    </AnalysisProvider>
  )
}
