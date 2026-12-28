export function bilanColis(messages) {
  const derniers = new Map();
  for (const message of messages) {
    const precedent = derniers.get(message.id);
    if (!precedent || message.revision >= precedent.revision) {
      derniers.set(message.id, message);
    }
  }
  const bilan = { en_attente: 0, en_route: 0, livre: 0 };
  for (const { etat } of derniers.values()) {
    if (etat !== 'annule') bilan[etat]++;
  }
  return bilan;
}
