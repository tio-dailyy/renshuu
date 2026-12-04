export function emptyProgress() {
  return { lastVersion: '1', sets: {} };
}

export function transition(progress, version, action, bank, random = Math.random) {
  const set = progress.sets[version] ??= { counts: {}, worked: [], deferred: [], current: null };
  set.deferred ??= [];
  if (action.type === 'open' || set.current?.id === action.id) progress.lastVersion = version;

  if (action.type !== 'open') {
    const current = set.current;
    if (!current || current.id !== action.id) return;
    if (action.type === 'answer') {
      if (current.choice !== null) return;
      const item = bank.find((question) => question.id === current.question);
      if (!item || !Number.isInteger(action.choice) || action.choice < 0 || action.choice >= item.options.length) return;
      current.choice = action.choice;
      const stat = set.counts[item.id] ??= { correct: 0, wrong: 0 };
      stat[action.choice === item.answer ? 'correct' : 'wrong']++;
      if (!set.worked.includes(item.id)) set.worked.push(item.id);
      set.deferred = set.deferred.filter((id) => id !== item.id);
    } else if (action.type === 'skip' && current.choice === null) {
      set.deferred = set.deferred.filter((id) => id !== current.question);
      set.deferred.push(current.question);
      set.current = null;
    } else if (action.type === 'next' && current.choice !== null) {
      set.current = null;
    }
  }
  if (set.current) return;
  if (set.worked.length >= bank.length) {
    set.worked = [];
    set.deferred = [];
  }

  const available = bank.filter((question) => !set.worked.includes(question.id));
  const priorities = available.map((question) => ({ question, tie: random() }));
  priorities.sort((a, b) => {
    const first = set.counts[a.question.id];
    const second = set.counts[b.question.id];
    const skippedFirst = set.deferred.indexOf(a.question.id);
    const skippedSecond = set.deferred.indexOf(b.question.id);
    return Number(skippedFirst >= 0) - Number(skippedSecond >= 0)
      || (skippedFirst >= 0 && skippedSecond >= 0 ? skippedFirst - skippedSecond : 0)
      || Number(Boolean(first)) - Number(Boolean(second))
      || (second?.wrong ?? 0) - (first?.wrong ?? 0)
      || (b.question.stars ?? 0) - (a.question.stars ?? 0)
      || a.tie - b.tie;
  });
  const first = priorities[0].question;
  const order = first.options.map((_, index) => index);
  for (let index = order.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  set.current = { id: crypto.randomUUID(), question: first.id, order, choice: null };
}
