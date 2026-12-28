export function bilanColis(messages) {
  const derniers = new Map();
  let revisionMax = -1;
  for (const message of messages) {
    if (message.revision > revisionMax) {
      derniers.clear();
      revisionMax = message.revision;
    }
    if (message.revision === revisionMax) derniers.set(message.id, message);
  }
  const bilan = { en_attente: 0, en_route: 0, livre: 0 };
  for (const { etat } of derniers.values()) {
    if (etat !== 'annule') bilan[etat]++;
  }
  return bilan;
}
