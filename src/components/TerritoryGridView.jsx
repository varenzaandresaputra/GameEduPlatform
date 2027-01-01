import { useMemo, useState } from "react";
import "./TerritoryGridView.css";

const TEAMS = {
  A: { code: "A", name: "Tim Komering", tone: "blue" },
  B: { code: "B", name: "Tim Ogan", tone: "orange" },
  C: { code: "C", name: "Tim Lematang", tone: "mint" },
  D: { code: "D", name: "Tim Musi", tone: "rose" },
};

const INITIAL_TILES = [
  // Baris 0
  { id: "r0c0", row: 0, col: 0, kind: "claimed", owner: "A", points: 100 },
  { id: "r0c1", row: 0, col: 1, kind: "claimed", owner: "A", points: 100 },
  { id: "r0c2", row: 0, col: 2, kind: "sprout", owner: null, points: 200 },
  { id: "r0c3", row: 0, col: 3, kind: "claimed", owner: "B", points: 100 },
  { id: "r0c4", row: 0, col: 4, kind: "claimed", owner: "B", points: 100 },
  // Baris 1
  { id: "r1c0", row: 1, col: 0, kind: "claimed", owner: "A", points: 100 },
  { id: "r1c1", row: 1, col: 1, kind: "sprout", owner: null, points: 300 },
  { id: "r1c2", row: 1, col: 2, kind: "neutral", owner: null, points: 300 },
  { id: "r1c3", row: 1, col: 3, kind: "neutral", owner: null, points: 300 },
  { id: "r1c4", row: 1, col: 4, kind: "claimed", owner: "B", points: 100 },
  // Baris 2 (tengah = Lumbung 500)
  { id: "r2c0", row: 2, col: 0, kind: "sprout", owner: null, points: 200 },
  { id: "r2c1", row: 2, col: 1, kind: "neutral", owner: null, points: 300 },
  { id: "r2c2", row: 2, col: 2, kind: "barn", owner: null, points: 500 },
  { id: "r2c3", row: 2, col: 3, kind: "neutral", owner: null, points: 300 },
  { id: "r2c4", row: 2, col: 4, kind: "neutral", owner: null, points: 200 },
  // Baris 3
  { id: "r3c0", row: 3, col: 0, kind: "claimed", owner: "C", points: 100 },
  { id: "r3c1", row: 3, col: 1, kind: "neutral", owner: null, points: 300 },
  { id: "r3c2", row: 3, col: 2, kind: "neutral", owner: null, points: 300 },
  { id: "r3c3", row: 3, col: 3, kind: "neutral", owner: null, points: 300 },
  { id: "r3c4", row: 3, col: 4, kind: "claimed", owner: "D", points: 100 },
  // Baris 4
  { id: "r4c0", row: 4, col: 0, kind: "claimed", owner: "C", points: 100 },
  { id: "r4c1", row: 4, col: 1, kind: "neutral", owner: null, points: 100 },
  { id: "r4c2", row: 4, col: 2, kind: "neutral", owner: null, points: 200 },
  { id: "r4c3", row: 4, col: 3, kind: "claimed", owner: "D", points: 100 },
  { id: "r4c4", row: 4, col: 4, kind: "claimed", owner: "D", points: 100 },
];

const SAMPLE_PROMPTS = [
  {
    q: "Jika f(x) = 2x + 3 dan g(x) = x², maka nilai (f ∘ g)(2) adalah?",
    choices: ["11", "19", "25", "7"],
    answerIndex: 0,
  },
  {
    q: "Diketahui f(x) = 3x - 4. Nilai f⁻¹(5) adalah?",
    choices: ["3", "11", "2", "1"],
    answerIndex: 0,
  },
  {
    q: "Jika f(x) = x + 2 dan g(x) = 3x, maka (g ∘ f)(4) sama dengan?",
    choices: ["18", "14", "12", "20"],
    answerIndex: 0,
  },
];

export default function TerritoryGridView({ questions = [] }) {
  const [tiles, setTiles] = useState(INITIAL_TILES);
  const [turnIndex, setTurnIndex] = useState(0);
  const [season, setSeason] = useState(4);
  const [activeTile, setActiveTile] = useState(null);
  const [pickedChoice, setPickedChoice] = useState(null);
  const [feedback, setFeedback] = useState("");

  const turnOrder = ["A", "B", "C", "D"];
  const currentTeamKey = turnOrder[turnIndex % turnOrder.length];
  const currentTeam = TEAMS[currentTeamKey];

  const promptBank = useMemo(() => {
    if (!Array.isArray(questions) || questions.length === 0) {
      return SAMPLE_PROMPTS;
    }
    return questions.map((item, idx) => {
      if (Array.isArray(item.options) && item.options.length >= 2) {
        return {
          q: item.question || item.prompt || SAMPLE_PROMPTS[idx % SAMPLE_PROMPTS.length].q,
          choices: item.options.slice(0, 4),
          answerIndex: 0,
        };
      }
      if (item.options && typeof item.options === "object") {
        const keys = ["A", "B", "C", "D"].filter((k) => item.options[k]);
        const choices = keys.map((k) => item.options[k]);
        const answerIndex = Math.max(0, keys.indexOf(item.answer));
        if (choices.length >= 2) {
          return {
            q: item.question || item.prompt || SAMPLE_PROMPTS[idx % SAMPLE_PROMPTS.length].q,
            choices,
            answerIndex,
          };
        }
      }
      return SAMPLE_PROMPTS[idx % SAMPLE_PROMPTS.length];
    });
  }, [questions]);

  const activePrompt = useMemo(() => {
    if (!activeTile) return null;
    const slot = (activeTile.row * 5 + activeTile.col) % promptBank.length;
    return promptBank[slot];
  }, [activeTile, promptBank]);

  const standings = useMemo(() => {
    const basePoints = { A: 300, B: 300, C: 200, D: 300 };
    const baseCount = { A: 3, B: 3, C: 2, D: 3 };

    return ["A", "B", "D", "C"].map((code) => {
      const extraTiles = tiles.filter(
        (t) => t.owner === code && !INITIAL_TILES.some((init) => init.id === t.id && init.owner === code)
      );
      const extraPts = extraTiles.reduce((acc, t) => acc + t.points, 0);
      return {
        ...TEAMS[code],
        tilesCount: baseCount[code] + extraTiles.length,
        points: basePoints[code] + extraPts,
      };
    });
  }, [tiles]);

  const handleTileClick = (tile) => {
    if (tile.kind === "claimed" && tile.owner === currentTeamKey) {
      setFeedback(`Petak ini sudah dikuasai oleh ${currentTeam.name}.`);
      return;
    }
    setActiveTile(tile);
    setPickedChoice(null);
    setFeedback("");
  };

  const handleAnswerChoice = (choiceIdx) => {
    if (!activeTile || !activePrompt) return;
    setPickedChoice(choiceIdx);

    const isCorrect = choiceIdx === activePrompt.answerIndex;
    if (isCorrect) {
      setTiles((prev) =>
        prev.map((t) =>
          t.id === activeTile.id
            ? { ...t, kind: "claimed", owner: currentTeamKey }
            : t
        )
      );
      setFeedback(
        `Benar! ${currentTeam.name} merebut petak (+${activeTile.points} poin).`
      );
    } else {
      setFeedback(
        `Jawaban belum tepat. Giliran berpindah ke tim berikutnya.`
      );
    }

    setTimeout(() => {
      setActiveTile(null);
      setPickedChoice(null);
      setTurnIndex((prev) => prev + 1);
      setSeason((prev) => (prev < 12 ? prev + 1 : 1));
    }, 900);
  };

  return (
    <section className="dolan-tg-shell" aria-label="Territory Grid di smartboard">
      <header className="dolan-tg-header">
        <div className="dolan-tg-title-group">
          <h2>Rebut Sawah</h2>
          <span className="dolan-tg-mode-pill">Territory Grid</span>
          <span className="dolan-tg-submeta">
            Matematika · Bab 2 Fungsi · mode Arena
          </span>
        </div>

        <div className="dolan-tg-header-right">
          <span className="dolan-tg-season">Musim tanam {season} / 12</span>
          <div className="dolan-tg-room-badge">
            <span>Kode room</span>
            <strong>615 207</strong>
          </div>
        </div>
      </header>

      {feedback && (
        <div className="dolan-tg-toast" role="status">
          {feedback}
        </div>
      )}

      <div className="dolan-tg-body">
        <div className="dolan-tg-board-frame">
          <div className="dolan-tg-grid" role="grid" aria-label="Papan sawah 5x5">
            {tiles.map((tile) => {
              const isBarn = tile.kind === "barn";
              const isSprout = tile.kind === "sprout";
              const ownerTeam = tile.owner ? TEAMS[tile.owner] : null;

              let tileClass = "dolan-tg-tile";
              if (ownerTeam) {
                tileClass += ` is-owned tone-${ownerTeam.tone}`;
              } else if (isBarn) {
                tileClass += " is-barn";
              } else if (isSprout) {
                tileClass += " is-sprout";
              } else {
                tileClass += " is-neutral";
              }

              return (
                <button
                  key={tile.id}
                  type="button"
                  className={tileClass}
                  onClick={() => handleTileClick(tile)}
                  title={
                    isBarn
                      ? "Lumbung padi (500)"
                      : isSprout
                      ? `Petak bertanda tunas (${tile.points})`
                      : `Petak (${tile.points})`
                  }
                >
                  {ownerTeam ? (
                    <>
                      <span className="tg-owner-circle">{ownerTeam.code}</span>
                      <span className="tg-tile-pts">{tile.points}</span>
                    </>
                  ) : isBarn ? (
                    <>
                      <span className="tg-barn-icon" aria-hidden="true">
                        ⌂
                      </span>
                      <span className="tg-barn-label">Lumbung {tile.points}</span>
                    </>
                  ) : (
                    <>
                      {isSprout && (
                        <span className="tg-sprout-mark" aria-hidden="true">
                          🌱
                        </span>
                      )}
                      <span className="tg-tile-pts">{tile.points}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <aside className="dolan-tg-sidebar">
          <div className="dolan-tg-turn-card">
            <span className="tg-turn-kicker">Giliran menanam</span>
            <strong className="tg-turn-team">{currentTeam.name}</strong>
            <p className="tg-turn-desc">
              Kapten memilih petak bertanda tunas, yang bersebelahan dengan sawah tim.
            </p>
          </div>

          <div className="dolan-tg-tip-box">
            Ketuk petak bertanda tunas untuk membuka soal. Petak tengah adalah{" "}
            <strong>lumbung padi (500)</strong>: soal tersulit, panen terbesar.
          </div>

          <div className="dolan-tg-standings-card">
            <h3>Hasil panen sementara</h3>
            <ul className="tg-standings-list">
              {standings.map((row) => (
                <li key={row.code}>
                  <span className={`tg-mini-badge tone-${row.tone}`}>
                    {row.code}
                  </span>
                  <span className="tg-st-name">{row.name}</span>
                  <span className="tg-st-count">{row.tilesCount} petak</span>
                  <strong className="tg-st-pts">{row.points}</strong>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {activeTile && activePrompt && (
        <div
          className="dolan-tg-modal-bg"
          onClick={() => setActiveTile(null)}
        >
          <div className="dolan-tg-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tg-modal-top">
              <span>
                {currentTeam.name} · Nilai Petak {activeTile.points} poin
              </span>
              <button
                type="button"
                className="tg-modal-close"
                onClick={() => setActiveTile(null)}
              >
                ×
              </button>
            </div>
            <h3>{activePrompt.q}</h3>
            <div className="tg-choice-grid">
              {activePrompt.choices.map((ch, idx) => (
                <button
                  key={ch}
                  type="button"
                  className={
                    pickedChoice === idx ? "tg-choice-btn is-picked" : "tg-choice-btn"
                  }
                  onClick={() => handleAnswerChoice(idx)}
                >
                  <strong>{["A", "B", "C", "D"][idx]}</strong>
                  <span>{ch}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}