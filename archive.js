const archive = [
  [
    1950,
    /intelligence|conscious|imitation|turing/i,
    "Turing · Computing Machinery and Intelligence",
    "An imitation game supplies a behavioural test, not proof of consciousness.",
    "https://www.cs.cmu.edu/~15281-s24/lectures/Lecture1_S24.pdf#page=24",
  ],
  [
    1985,
    /robot|navigation|obstacle|layered control/i,
    "Brooks · MIT AI Memo 864",
    "A lower control layer can keep running while higher layers direct a mobile robot.",
    "https://people.csail.mit.edu/brooks/papers/AIM-864.pdf",
  ],
  [
    2013,
    /game|reinforcement|atari|q-learning/i,
    "Mnih et al. · Playing Atari with Deep Reinforcement Learning",
    "A neural controller learned policies from visual game inputs.",
    "https://arxiv.org/abs/1312.5602",
  ],
  [
    2017,
    /attention|transformer|language model/i,
    "Vaswani et al. · Attention Is All You Need",
    "The Transformer uses attention for sequence modelling without recurrent layers.",
    "https://arxiv.org/abs/1706.03762",
  ],
];
export function lookup(w, text) {
  return archive
    .filter(
      ([year, re]) =>
        year <= w.year + Math.floor(w.month / 12) && re.test(text),
    )
    .map(([year, , title, finding, url]) => ({ year, title, finding, url }));
}
