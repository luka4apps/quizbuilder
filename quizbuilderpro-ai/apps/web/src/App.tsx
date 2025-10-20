import { Link, Route, Routes } from "react-router-dom";
import { motion } from "framer-motion";
import EditorPage from "./pages/EditorPage";
import RunnerPage from "./pages/RunnerPage";
import DashboardPage from "./pages/DashboardPage";
import SummaryPage from "./pages/SummaryPage";

function Home() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="text-xl font-semibold tracking-tight">QuizBuilderPro.ai</div>
          <nav className="flex gap-4 text-sm">
            <a href="#features" className="hover:underline">Features</a>
            <a href="#docs" className="hover:underline">Docs</a>
            <Link to="/app" className="px-3 py-1.5 rounded bg-brand-500 text-white hover:bg-brand-600 transition">Open App</Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-6 py-16 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <h1 className="text-4xl md:text-5xl font-bold leading-tight">Turn any document into interactive quizzes — instantly.</h1>
            <p className="mt-4 text-zinc-600">Upload a Word doc or paste Markdown. Generate, edit, and publish beautiful quizzes with weighted scoring.</p>
            <div className="mt-6 flex gap-3">
              <Link to="/app" className="px-4 py-2 rounded bg-brand-500 text-white hover:bg-brand-600 transition">Get Started</Link>
              <a href="#" className="px-4 py-2 rounded border hover:bg-zinc-50 transition">Learn More</a>
            </div>
          </div>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="rounded-xl border p-6 shadow-sm bg-white">
            <div className="text-sm font-medium">Live Preview</div>
            <div className="mt-4 p-4 rounded-lg bg-zinc-50">
              <div className="text-xs text-zinc-500 mb-2">Question 1 of 5</div>
              <div className="font-semibold">What is weighted scoring?</div>
              <ul className="mt-3 grid gap-2">
                {[
                  "Each question has a weight from 1 to 5.",
                  "Correct answers earn points equal to the weight.",
                  "Final score is total earned weight over total weight.",
                ].map((o, i) => (
                  <li key={i} className="px-3 py-2 rounded border bg-white hover:bg-zinc-50 cursor-pointer">{o}</li>
                ))}
              </ul>
            </div>
          </motion.div>
        </section>
      </main>
      <footer className="border-t">
        <div className="max-w-6xl mx-auto px-6 py-6 text-sm text-zinc-500">© {new Date().getFullYear()} QuizBuilderPro.ai</div>
      </footer>
    </div>
  );
}

function AppShell() {
  return (
    <div className="min-h-screen">
      <div className="max-w-5xl mx-auto px-6 py-10">
        <h2 className="text-2xl font-semibold">Dashboard</h2>
        <p className="mt-2 text-zinc-600">Create and manage your quizzes.</p>
        <DashboardPage />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/app" element={<AppShell />} />
      <Route path="/app/quizzes/:id/editor" element={<EditorPage />} />
      <Route path="/@:username/:slug" element={<RunnerPage />} />
      <Route path="/@:username/:slug/summary" element={<SummaryPage />} />
    </Routes>
  );
}
