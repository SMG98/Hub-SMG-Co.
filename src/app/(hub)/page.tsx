import { Suspense } from "react";
import { usuarioAtual } from "@/lib/auth/sessao";

async function Saudacao() {
  const usuario = await usuarioAtual();
  return <h1 className="text-2xl font-semibold">Olá, {usuario.nome.split(" ")[0]}</h1>;
}

export default function Inicio() {
  return (
    <div className="mx-auto max-w-5xl">
      <Suspense fallback={<div className="h-8" />}>
        <Saudacao />
      </Suspense>
      <p className="mt-1 text-nevoa/80">
        Bem-vindo ao HUB da SMG &amp; Co. Os módulos entram aqui conforme forem ficando prontos.
      </p>
    </div>
  );
}
