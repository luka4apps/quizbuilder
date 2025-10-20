import { createApp } from "./app";

const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;

const app = createApp();

app.listen(PORT, () => {
  console.log(`[api] listening on http://localhost:${PORT}`);
});
