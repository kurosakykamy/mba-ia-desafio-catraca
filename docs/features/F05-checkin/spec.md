# F05 — Check-in — Spec

Decisões técnicas. Critérios de aceite: ver `docs/prd.md` → "F05 — Check-in".

## Função pura, ordenada, sem efeito colateral

`src/domain/checkin.ts#resolveCheckinMessage` recebe o status do evento e o ticket já resolvido
pelo código (ou `null`), e retorna `{message, granted}` seguindo exatamente a ordem de R10:

1. ingresso inexistente **ou de outro evento** → `Ingresso inválido para este evento`
2. evento cancelado → `Evento cancelado`
3. ingresso não confirmado → `Ingresso não confirmado`
4. ingresso já utilizado → `Ingresso já utilizado`
5. senão → `Entrada liberada` (`granted: true`)

A comparação `ticket.eventId !== eventId` no primeiro ramo é o que garante a precedência exigida
pelo brief: código de outro evento vence mesmo quando o evento consultado está cancelado (testado
explicitamente em `tests/unit/checkin.test.ts`).

Função pura — sem query, sem `await` — para que o teste unitário cubra as cinco mensagens e a
precedência sem precisar de banco. O efeito colateral (`markCheckedIn`) só acontece na rota,
e só quando `granted === true`.

## Isolamento reaproveitado de F02

A rota `POST /organizer/events/:id/checkin` usa `getEventForOrganizer` (mesma função de F02) antes
de resolver o código — um organizador só faz check-in nos próprios eventos, com o mesmo 404
uniforme de R13. Nenhuma lógica de isolamento nova foi escrita; é reuso direto.

## Strings em um único módulo

As cinco mensagens vivem em `CHECKIN_MESSAGES`, um único objeto exportado — escrever a string
duas vezes (uma no domínio, outra num teste ou noutra rota) é a forma mais comum de divergir um
acento ou um caractere, por isso só existe uma fonte.

## Campo de check-in sempre visível (mesmo em evento cancelado)

R10 permite que `Evento cancelado` substitua o campo em evento cancelado, mas também permite
manter o campo — nesse caso a lista ordenada vale integralmente. Optamos por manter o campo
sempre visível: mais simples, e o próprio `resolveCheckinMessage` já produz `Evento cancelado`
corretamente quando aplicável, então não há necessidade de esconder o formulário.
