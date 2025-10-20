import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useState } from "react";

export default function DashboardPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: quizzes = [], isLoading } = useQuery({ queryKey: ["quizzes"], queryFn: api.listQuizzes });
  const [title, setTitle] = useState("");
  const create = useMutation({
    mutationFn: (t: string) => api.createQuiz({ title: t }),
    onSuccess: (quiz: any) => {
      setTitle("");
      qc.invalidateQueries({ queryKey: ["quizzes"] });
      if (quiz?.id) {
        navigate(`/app/quizzes/${quiz.id}/editor`);
      }
    },
  });
  return (
    <div className="mt-6">
      <div className="flex gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New quiz title" className="px-3 py-2 border rounded w-72" />
        <button onClick={() => title && create.mutate(title)} className="px-3 py-2 rounded bg-brand-500 text-white hover:bg-brand-600">New Quiz</button>
      </div>
      <div className="mt-6 grid gap-3">
        {isLoading && <div className="text-sm text-zinc-500">Loading...</div>}
        {quizzes.map((q: any) => (
          <div key={q.id} className="p-4 rounded border flex items-center justify-between">
            <div>
              <div className="font-medium">{q.title}</div>
              <div className="text-xs text-zinc-500">Status: {q.status} · Slug: {q.slug}</div>
            </div>
            <div className="flex gap-2">
              <Link to={`/app/quizzes/${q.id}/editor`} className="px-3 py-1.5 rounded border hover:bg-zinc-50">Open Editor</Link>
              <Link to={`/@demo/${q.slug}`} className="px-3 py-1.5 rounded border hover:bg-zinc-50">Preview Runner</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
