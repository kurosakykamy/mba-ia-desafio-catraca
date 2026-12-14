import type { FastifyInstance } from "fastify";
import {
  createParticipant,
  EmailAlreadyRegisteredError,
  verifyCredentials,
} from "../domain/users.js";
import { logIn, logOut } from "../web/session.js";
import { escapeHtml, page } from "../web/html.js";

interface SignupBody {
  name?: string;
  email?: string;
  password?: string;
}

interface LoginBody {
  email?: string;
  password?: string;
}

function signupForm(error?: string): string {
  return page(
    "Criar conta",
    `<h1>Criar conta de participante</h1>
${error ? `<p role="alert">${escapeHtml(error)}</p>` : ""}
<form method="post" action="/signup">
  <label>Nome <input name="name" required /></label>
  <label>E-mail <input name="email" type="email" required /></label>
  <label>Senha <input name="password" type="password" required minlength="6" /></label>
  <button type="submit">Criar conta</button>
</form>
<p><a href="/login">Já tenho conta</a></p>`,
  );
}

function loginForm(error?: string): string {
  return page(
    "Entrar",
    `<h1>Entrar</h1>
${error ? `<p role="alert">${escapeHtml(error)}</p>` : ""}
<form method="post" action="/login">
  <label>E-mail <input name="email" type="email" required /></label>
  <label>Senha <input name="password" type="password" required /></label>
  <button type="submit">Entrar</button>
</form>
<p><a href="/signup">Criar conta</a></p>`,
  );
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.get("/signup", async (_request, reply) => {
    await reply.type("text/html").send(signupForm());
  });

  app.post<{ Body: SignupBody }>("/signup", async (request, reply) => {
    const { name, email, password } = request.body;
    if (!name || !email || !password || password.length < 6) {
      await reply
        .code(422)
        .type("text/html")
        .send(
          signupForm(
            "Preencha nome, e-mail e uma senha com pelo menos 6 caracteres.",
          ),
        );
      return;
    }
    try {
      const user = await createParticipant({ name, email, password });
      logIn(reply, user.id);
      await reply.redirect("/");
    } catch (err) {
      if (err instanceof EmailAlreadyRegisteredError) {
        await reply
          .code(409)
          .type("text/html")
          .send(signupForm("Este e-mail já está cadastrado."));
        return;
      }
      throw err;
    }
  });

  app.get("/login", async (_request, reply) => {
    await reply.type("text/html").send(loginForm());
  });

  app.post<{ Body: LoginBody }>("/login", async (request, reply) => {
    const { email, password } = request.body;
    if (!email || !password) {
      await reply
        .code(422)
        .type("text/html")
        .send(loginForm("Informe e-mail e senha."));
      return;
    }
    const user = await verifyCredentials(email, password);
    if (!user) {
      await reply
        .code(401)
        .type("text/html")
        .send(loginForm("E-mail ou senha inválidos."));
      return;
    }
    logIn(reply, user.id);
    await reply.redirect(user.role === "organizer" ? "/organizer" : "/");
  });

  app.post("/logout", async (_request, reply) => {
    logOut(reply);
    await reply.redirect("/login");
  });
}
