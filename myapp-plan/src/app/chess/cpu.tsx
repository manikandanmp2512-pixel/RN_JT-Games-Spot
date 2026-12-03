
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Move, Square } from "chess.js";
import { Chess } from "chess.js";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import ChessGameSettings, {
  useChessSettings,
} from "@/components/chess/ChessGameSettings";

import ChessBoard, {
  BoardImageTheme,
  CHESS_BOARD_THEME_STORAGE_KEY,
  CHESS_PIECE_SET_STORAGE_KEY,
} from "@/components/chess/ChessBoard";

import type { ChessPieceSet } from "@/components/chess/ChessBoard";
import type { Difficulty } from "@/types/chess";

import { playChessMoveSound } from "@/components/chess/chessSound";
import { useAppTheme } from "@/context/AppThemeContext";
import { getLoggedInPlayerName } from "@/utils/playerStorage";

/* -------------------------------------------------------------------------- */
/* CPU ENGINE CONFIGURATION                                                   */
/* -------------------------------------------------------------------------- */

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

const MATE_SCORE = 100000;

const VALID_BOARD_THEMES: BoardImageTheme[] = [
  "images_1",
  "images_2",
  "images_3",
  "images_4",
  "images_5",
  "images_6",
  "images_7",
  "images_8",
  "images_9",
  "images_10",
];

type PromotionPiece = "q" | "r" | "b" | "n";

type PendingPromotion = {
  from: Square;
  to: Square;
} | null;

type LastMove = {
  from: Square;
  to: Square;
} | null;

/* -------------------------------------------------------------------------- */
/* DIFFICULTY CONFIGURATION                                                   */
/* -------------------------------------------------------------------------- */

const CPU_SEARCH_DEPTH: Record<Difficulty, number> = {
  simple: 1,
  medium: 2,
  complex: 4,
};

/* -------------------------------------------------------------------------- */
/* MOVE ORDERING                                                              */
/* -------------------------------------------------------------------------- */

function getMoveOrderScore(move: Move): number {
  let score = 0;

  if (move.captured) {
    const capturedValue = PIECE_VALUES[move.captured] || 0;
    const movingValue = PIECE_VALUES[move.piece] || 0;

    score += 10000 + capturedValue * 10 - movingValue;
  }

  if (move.promotion) {
    score += 15000 + (PIECE_VALUES[move.promotion] || 0);
  }

  if (move.san.includes("#")) {
    score += 50000;
  } else if (move.san.includes("+")) {
    score += 800;
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort(
    (a, b) => getMoveOrderScore(b) - getMoveOrderScore(a)
  );
}

/* -------------------------------------------------------------------------- */
/* POSITION EVALUATION                                                        */
/* Positive score = White advantage                                           */
/* Negative score = Black advantage                                           */
/* -------------------------------------------------------------------------- */

function evaluatePosition(game: Chess): number {
  if (game.isCheckmate()) {
    return game.turn() === "w" ? -MATE_SCORE : MATE_SCORE;
  }

  if (game.isDraw() || game.isGameOver()) {
    return 0;
  }

  const board = game.board();
  let score = 0;

  let whiteMaterial = 0;
  let blackMaterial = 0;

  let whiteBishops = 0;
  let blackBishops = 0;

  const whitePawnFiles = Array(8).fill(0) as number[];
  const blackPawnFiles = Array(8).fill(0) as number[];

  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];

      if (!piece) continue;

      const multiplier = piece.color === "w" ? 1 : -1;
      const value = PIECE_VALUES[piece.type] || 0;

      score += multiplier * value;

      if (piece.color === "w") {
        whiteMaterial += value;
      } else {
        blackMaterial += value;
      }

      const centerDistance =
        Math.abs(3.5 - col) + Math.abs(3.5 - row);

      const centerBonus = Math.max(0, 7 - centerDistance * 2);

      /* Central control */

      if (piece.type === "n") {
        score += multiplier * centerBonus * 10;
      }

      if (piece.type === "b") {
        score += multiplier * centerBonus * 7;
      }

      if (piece.type === "q") {
        score += multiplier * centerBonus * 3;
      }

      /* Pawn advancement and structure */

      if (piece.type === "p") {
        const advancement =
          piece.color === "w" ? 6 - row : row - 1;

        score += multiplier * advancement * 9;

        if (col >= 2 && col <= 5) {
          score += multiplier * 12;
        }

        if (piece.color === "w") {
          whitePawnFiles[col] += 1;
        } else {
          blackPawnFiles[col] += 1;
        }

        if (col === 3 || col === 4) {
          score += multiplier * 8;
        }
      }

      /* Rook open-file activity */

      if (piece.type === "r") {
        const hasOwnPawn = board.some(
          (rank) =>
            rank[col]?.type === "p" &&
            rank[col]?.color === piece.color
        );

        if (!hasOwnPawn) {
          score += multiplier * 22;
        }
      }

      /* Bishop pair */

      if (piece.type === "b") {
        if (piece.color === "w") {
          whiteBishops += 1;
        } else {
          blackBishops += 1;
        }
      }

      /* King safety */

      if (piece.type === "k") {
        const totalNonKingPieces = board
          .flat()
          .filter((p) => p && p.type !== "k").length;

        if (totalNonKingPieces > 8) {
          const kingCenterPenalty =
            Math.max(0, 4 - centerDistance) * 12;

          score -= multiplier * kingCenterPenalty;
        } else {
          score += multiplier * centerBonus * 5;
        }
      }
    }
  }

  if (whiteBishops >= 2) score += 35;
  if (blackBishops >= 2) score -= 35;

  /* Penalize doubled pawns */

  for (let file = 0; file < 8; file += 1) {
    if (whitePawnFiles[file] > 1) {
      score -= (whitePawnFiles[file] - 1) * 15;
    }

    if (blackPawnFiles[file] > 1) {
      score += (blackPawnFiles[file] - 1) * 15;
    }
  }

  /* Small material-based endgame adjustment */

  const remainingMaterial = whiteMaterial + blackMaterial;

  if (remainingMaterial < 5000) {
    score += game.turn() === "b" ? -2 : 2;
  }

  return score;
}

/* -------------------------------------------------------------------------- */
/* MINIMAX WITH ALPHA-BETA PRUNING                                             */
/* -------------------------------------------------------------------------- */

function minimax(
  game: Chess,
  depth: number,
  alpha: number,
  beta: number
): number {
  if (game.isCheckmate()) {
    return game.turn() === "w" ? -MATE_SCORE : MATE_SCORE;
  }

  if (game.isDraw() || game.isGameOver()) {
    return 0;
  }

  if (depth <= 0) {
    return evaluatePosition(game);
  }

  const moves = orderMoves(
    game.moves({ verbose: true }) as Move[]
  );

  if (moves.length === 0) {
    return evaluatePosition(game);
  }

  const maximizing = game.turn() === "w";

  if (maximizing) {
    let bestScore = -Infinity;

    for (const move of moves) {
      game.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion || "q",
      });

      const score = minimax(
        game,
        depth - 1,
        alpha,
        beta
      );

      game.undo();

      bestScore = Math.max(bestScore, score);
      alpha = Math.max(alpha, bestScore);

      if (beta <= alpha) {
        break;
      }
    }

    return bestScore;
  }

  let bestScore = Infinity;

  for (const move of moves) {
    game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion || "q",
    });

    const score = minimax(
      game,
      depth - 1,
      alpha,
      beta
    );

    game.undo();

    bestScore = Math.min(bestScore, score);
    beta = Math.min(beta, bestScore);

    if (beta <= alpha) {
      break;
    }
  }

  return bestScore;
}

/* -------------------------------------------------------------------------- */
/* SIMPLE CPU                                                                 */
/* -------------------------------------------------------------------------- */

function chooseSimpleMoveFromPosition(
  position: Chess,
  moves: Move[]
): Move | null {
  if (!moves.length) return null;

  const scored = moves.map((move) => {
    const test = new Chess(position.fen());

    test.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion || "q",
    });

    const positionScore = evaluatePosition(test);

    return {
      move,
      score: positionScore + Math.random() * 140,
    };
  });

  // CPU is Black, so lower scores are better.
  scored.sort((a, b) => a.score - b.score);

  const count = Math.min(5, scored.length);

  return (
    scored[Math.floor(Math.random() * count)]?.move || null
  );
}

/* -------------------------------------------------------------------------- */
/* MEDIUM AND COMPLEX CPU                                                     */
/* -------------------------------------------------------------------------- */

function chooseSearchedMove(
  position: Chess,
  depth: number
): Move | null {
  const game = new Chess(position.fen());

  const moves = orderMoves(
    game.moves({ verbose: true }) as Move[]
  );

  if (!moves.length) return null;

  let bestMove: Move | null = null;
  let bestScore = Infinity;

  // Root search is minimizing because CPU plays Black.
  let beta = Infinity;
  const alpha = -Infinity;

  for (const move of moves) {
    game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion || "q",
    });

    const score = minimax(
      game,
      depth - 1,
      alpha,
      beta
    );

    game.undo();

    const adjustedScore = score + Math.random() * 0.1;

    if (adjustedScore < bestScore) {
      bestScore = adjustedScore;
      bestMove = move;
    }

    beta = Math.min(beta, bestScore);
  }

  return bestMove;
}

/* -------------------------------------------------------------------------- */
/* CPU MOVE SELECTOR                                                           */
/* -------------------------------------------------------------------------- */

function chooseCpuMove(
  position: Chess,
  difficulty: Difficulty
): Move | null {
  const moves = position.moves({
    verbose: true,
  }) as Move[];

  if (!moves.length) return null;

  if (difficulty === "simple") {
    return chooseSimpleMoveFromPosition(position, moves);
  }

  const depth = CPU_SEARCH_DEPTH[difficulty];

  return chooseSearchedMove(position, depth);
}

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                     */
/* -------------------------------------------------------------------------- */

const isValidPieceSet = (
  value: unknown
): value is ChessPieceSet =>
  value === "set_1" ||
  value === "set_2" ||
  value === "set_3" ||
  value === "set_4";

/* -------------------------------------------------------------------------- */
/* CPU CHESS SCREEN                                                            */
/* -------------------------------------------------------------------------- */

export default function ChessCpuScreen() {
  const { isDark } = useAppTheme();

  const params = useLocalSearchParams<{
    mode?: string;
    difficulty?: string;
    theme?: string;
    pieceSet?: string;
  }>();

  const [playerName, setPlayerName] = useState("You");
  const [game, setGame] = useState(() => new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [thinking, setThinking] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);

  const [pendingPromotion, setPendingPromotion] =
    useState<PendingPromotion>(null);

  // Store the exact squares of the previous move for ChessBoard highlights.
  const [lastMove, setLastMove] = useState<LastMove>(null);

  const { settings, toggle } = useChessSettings();

  const [difficulty, setDifficulty] = useState<Difficulty>(
    params.difficulty === "simple" ||
      params.difficulty === "complex"
      ? (params.difficulty as Difficulty)
      : "medium"
  );

  const [pieceSet, setPieceSet] = useState<ChessPieceSet>(
    isValidPieceSet(params.pieceSet)
      ? params.pieceSet
      : "set_1"
  );

  const [boardTheme, setBoardTheme] =
    useState<BoardImageTheme>("images_1");

  /* ------------------------------------------------------------------------ */
  /* LOAD PLAYER NAME                                                         */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    let active = true;

    getLoggedInPlayerName()
      .then((name) => {
        if (active && name) {
          setPlayerName(name);
        }
      })
      .catch((error) => {
        console.warn("Unable to load player name:", error);
      });

    return () => {
      active = false;
    };
  }, []);

  /* ------------------------------------------------------------------------ */
  /* LOAD PIECE SET                                                           */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    let active = true;

    if (isValidPieceSet(params.pieceSet)) {
      setPieceSet(params.pieceSet);

      return () => {
        active = false;
      };
    }

    AsyncStorage.getItem(CHESS_PIECE_SET_STORAGE_KEY)
      .then((savedSet) => {
        if (active && isValidPieceSet(savedSet)) {
          setPieceSet(savedSet);
        }
      })
      .catch((error) => {
        console.warn(
          "Unable to load selected chess piece style:",
          error
        );
      });

    return () => {
      active = false;
    };
  }, [params.pieceSet]);

  /* ------------------------------------------------------------------------ */
  /* LOAD BOARD THEME                                                         */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    let active = true;

    const loadBoardTheme = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem(
          CHESS_BOARD_THEME_STORAGE_KEY
        );

        if (
          savedTheme &&
          VALID_BOARD_THEMES.includes(
            savedTheme as BoardImageTheme
          )
        ) {
          if (active) {
            setBoardTheme(savedTheme as BoardImageTheme);
          }

          return;
        }

        const routeTheme = params.theme;

        if (
          routeTheme &&
          VALID_BOARD_THEMES.includes(
            routeTheme as BoardImageTheme
          )
        ) {
          if (active) {
            setBoardTheme(routeTheme as BoardImageTheme);
          }

          return;
        }

        const legacyThemes: Record<string, BoardImageTheme> = {
          wood: "images_1",
          marble: "images_2",
          neon: "images_3",
        };

        if (active && routeTheme && legacyThemes[routeTheme]) {
          setBoardTheme(legacyThemes[routeTheme]);
        }
      } catch (error) {
        console.warn(
          "Unable to load selected chess board:",
          error
        );
      }
    };

    void loadBoardTheme();

    return () => {
      active = false;
    };
  }, [params.theme]);

  /* ------------------------------------------------------------------------ */
  /* COMMIT PLAYER MOVE                                                       */
  /* ------------------------------------------------------------------------ */

  const commitPlayerMove = (
    from: Square,
    to: Square,
    promotion: PromotionPiece
  ) => {
    try {
      const next = new Chess(game.fen());

      const result = next.move({
        from,
        to,
        promotion,
      });

      if (!result) return;

      const commit = () => {
        setGame(next);

        // Save both squares so ChessBoard can highlight them.
        setLastMove({
          from: result.from,
          to: result.to,
        });

        setSelected(null);
        setPendingPromotion(null);

        playChessMoveSound(settings.sound);
      };

      if (settings.pieceAnimation) {
        setTimeout(commit, 120);
      } else {
        commit();
      }
    } catch (error) {
      console.log("CPU player move error:", error);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* PLAYER MOVE REQUEST                                                      */
  /* ------------------------------------------------------------------------ */

  const requestPlayerMove = (
    from: Square,
    to: Square
  ) => {
    const test = new Chess(game.fen());

    try {
      const move = test.move({
        from,
        to,
        promotion: "q",
      });

      if (!move) return;

      const isPromotion =
        move.promotion === "q" ||
        move.promotion === "r" ||
        move.promotion === "b" ||
        move.promotion === "n";

      const continueMove = () => {
        if (settings.autoPromoteQueen || !isPromotion) {
          if (settings.confirmMoves) {
            Alert.alert(
              "Confirm move",
              `${move.from} → ${move.to}${
                move.promotion ? "=Q" : ""
              }`,
              [
                {
                  text: "Cancel",
                  style: "cancel",
                  onPress: () => setSelected(null),
                },
                {
                  text: "Move",
                  onPress: () =>
                    commitPlayerMove(from, to, "q"),
                },
              ]
            );
          } else {
            commitPlayerMove(from, to, "q");
          }

          return;
        }

        setPendingPromotion({ from, to });
      };

      continueMove();
    } catch {
      const ownPiece = game.get(to);

      if (ownPiece?.color === "w") {
        setSelected(to);
      } else {
        setSelected(null);
      }
    }
  };

  /* ------------------------------------------------------------------------ */
  /* BOARD INPUT                                                              */
  /* ------------------------------------------------------------------------ */

  const move = (square: Square) => {
    if (
      game.isGameOver() ||
      game.turn() !== "w" ||
      thinking ||
      pendingPromotion
    ) {
      return;
    }

    if (!selected) {
      const piece = game.get(square);

      if (piece?.color === "w") {
        setSelected(square);
      }

      return;
    }

    if (selected === square) {
      setSelected(null);
      return;
    }

    const piece = game.get(square);

    if (piece?.color === "w") {
      setSelected(square);
      return;
    }

    requestPlayerMove(selected, square);
  };

  /* ------------------------------------------------------------------------ */
  /* CPU TURN                                                                 */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    if (game.isGameOver() || game.turn() !== "b") {
      setThinking(false);
      return;
    }

    let active = true;

    setThinking(true);

    const delay =
      difficulty === "simple"
        ? 450
        : difficulty === "medium"
        ? 800
        : 1200;

    const timer = setTimeout(() => {
      if (!active) return;

      try {
        const cpu = new Chess(game.fen());

        const chosen = chooseCpuMove(cpu, difficulty);

        if (!chosen) {
          setThinking(false);
          return;
        }

        const result = cpu.move({
          from: chosen.from,
          to: chosen.to,
          promotion: chosen.promotion || "q",
        });

        if (!result) {
          setThinking(false);
          return;
        }

        const commit = () => {
          if (!active) return;

          setGame(cpu);

          // Save CPU move squares for the same board highlight.
          setLastMove({
            from: result.from,
            to: result.to,
          });

          setSelected(null);

          playChessMoveSound(settings.sound);

          setThinking(false);
        };

        if (settings.pieceAnimation) {
          setTimeout(commit, 120);
        } else {
          commit();
        }
      } catch (error) {
        console.error("CPU thinking error:", error);
        setThinking(false);
      }
    }, delay);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    game,
    difficulty,
    settings.pieceAnimation,
    settings.sound,
  ]);

  /* ------------------------------------------------------------------------ */
  /* MOVE HELP                                                                */
  /* ------------------------------------------------------------------------ */

  // Keep the text list as well as the visual move-help dots on the board.
  const legalHelp =
    selected && settings.showMoveHelp
      ? game
          .moves({
            square: selected,
            verbose: true,
          })
          .map((item) => item.to)
          .join(", ")
      : "";

  /* ------------------------------------------------------------------------ */
  /* GAME STATUS                                                              */
  /* ------------------------------------------------------------------------ */

  const status = game.isCheckmate()
    ? "Checkmate"
    : game.isDraw()
    ? "Draw"
    : thinking
    ? difficulty === "complex"
      ? "CPU calculating..."
      : difficulty === "medium"
      ? "CPU thinking..."
      : "CPU choosing a move..."
    : game.inCheck()
    ? "Check! Your turn"
    : game.turn() === "w"
    ? "Your turn"
    : "CPU turn";

  /* ------------------------------------------------------------------------ */
  /* NEW GAME                                                                 */
  /* ------------------------------------------------------------------------ */

  const startNewGame = () => {
    setGame(new Chess());
    setSelected(null);
    setThinking(false);
    setLastMove(null);
    setPendingPromotion(null);
  };

  /* ------------------------------------------------------------------------ */
  /* UI                                                                       */
  /* ------------------------------------------------------------------------ */

  return (
    <View
      style={[
        styles.safe,
        {
          backgroundColor: isDark
            ? "#173A4C"
            : "#07151D",
        },
      ]}
    >
      <View style={styles.header}>
        <Pressable
          style={styles.back}
          onPress={() => router.back()}
        >
          <Ionicons
            name="arrow-back"
            size={25}
            color="#ffffff"
          />
        </Pressable>

        <View>
          <Text style={styles.title}>CPU CHESS</Text>
          <Text style={styles.sub}>
            {params.mode || "rapid"} • {difficulty}
          </Text>
        </View>

        <Pressable
          onPress={() => setSettingsVisible(true)}
          style={styles.gear}
        >
          <Ionicons
            name="settings-outline"
            size={24}
            color="#ffffff"
          />
        </Pressable>
      </View>

      <View style={styles.playerRowcpu}>
        <View>
          <Text style={styles.player}>🤖 CPU</Text>
          <Text style={styles.colorText}>♚ Black</Text>
        </View>
      </View>

      <ChessBoard
        game={game}
        selectedSquare={selected}
        onSquarePress={move}
        theme={boardTheme}
        orientation="white"
        pieceSet={pieceSet}

        // Highlight the from/to squares of the previous move.
        lastMove={lastMove}
        showLastMove={settings.showLastMove}

        // Show legal destination dots for the selected piece.
        showMoveHelp={settings.showMoveHelp}
      />

      {/* {settings.showLastMove && lastMove ? (
        <View style={styles.lastMove}>
          <Ionicons
            name="scan-outline"
            size={15}
            color="#ff9a1f"
          />

          <Text style={styles.lastMoveText}>
            Last move: {lastMove.from} → {lastMove.to}
          </Text>
        </View>
      ) : null} */}

      {settings.showMoveHelp && legalHelp ? (
        <Text style={styles.helpText}>
          Legal moves: {legalHelp}
        </Text>
      ) : null}

      <View style={styles.playerRowuser}>
        <View>
          <Text style={styles.player}>
            👤 {playerName}
          </Text>

          <Text style={styles.colorText}>♔ White</Text>
        </View>
      </View>

      <Text style={styles.status}>{status}</Text>

      <Pressable
        onPress={startNewGame}
        style={styles.new}
      >
        <Text style={styles.newText}>🔄 New Game</Text>
      </Pressable>

      <ChessGameSettings
        visible={settingsVisible}
        settings={settings}
        onToggle={toggle}
        onClose={() => setSettingsVisible(false)}
      />

      <Modal
        visible={!!pendingPromotion}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingPromotion(null)}
      >
        <View style={styles.promotionOverlay}>
          <View style={styles.promotionCard}>
            <Text style={styles.promotionTitle}>
              Choose promotion
            </Text>

            {(
              [
                ["q", "♛", "Queen"],
                ["r", "♜", "Rook"],
                ["b", "♝", "Bishop"],
                ["n", "♞", "Knight"],
              ] as Array<[PromotionPiece, string, string]>
            ).map(([piece, symbol, label]) => (
              <Pressable
                key={piece}
                style={styles.promotionButton}
                onPress={() => {
                  if (!pendingPromotion) return;

                  const { from, to } = pendingPromotion;

                  if (settings.confirmMoves) {
                    Alert.alert(
                      "Confirm move",
                      `${from} → ${to}=${label}`,
                      [
                        {
                          text: "Cancel",
                          style: "cancel",
                        },
                        {
                          text: "Move",
                          onPress: () =>
                            commitPlayerMove(from, to, piece),
                        },
                      ]
                    );
                  } else {
                    commitPlayerMove(from, to, piece);
                  }
                }}
              >
                <Text style={styles.promotionSymbol}>
                  {symbol}
                </Text>

                <Text style={styles.promotionLabel}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* STYLES                                                                     */
/* -------------------------------------------------------------------------- */

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    alignItems: "center",
    paddingTop: 46,
    paddingHorizontal: 10,
  },

  header: {
    backgroundColor: "#0c1829",
    width: "105%",
    maxWidth: 500,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    top: -46,
    height: 65,
    paddingHorizontal: 12,
  },

  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1a2c47",
  },

  title: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "900",
    textAlign: "center",
  },

  sub: {
    color: "#9DB6C1",
    fontSize: 10,
    textAlign: "center",
    marginTop: 2,
  },

  gear: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#1a2c47",
    alignItems: "center",
    justifyContent: "center",
  },

  status: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 8,
  },

  playerRowcpu: {
    width: "100%",
    marginHorizontal: 12,
    marginTop: -50,
    minHeight: 72,
    borderRadius: 15,
    backgroundColor: "#111f32",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },

  playerRowuser: {
    width: "100%",
    marginHorizontal: 12,
    marginTop: 20,
    minHeight: 72,
    borderRadius: 15,
    backgroundColor: "#111f32",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },

  player: {
    color: "#D8E5EA",
    fontSize: 14,
    fontWeight: "800",
  },

  colorText: {
    color: "#8EAAB8",
    fontSize: 10,
    marginTop: 3,
  },

  lastMove: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#111f32",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 8,
  },

  lastMoveText: {
    color: "#cbd7df",
    fontSize: 11,
    fontWeight: "700",
  },

  helpText: {
    color: "#ffb15c",
    fontSize: 11,
    marginTop: 5,
    fontWeight: "700",
  },

  new: {
    marginTop: 16,
    backgroundColor: "#2563EB",
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 11,
  },

  newText: {
    color: "#FFF",
    fontWeight: "900",
  },

  promotionOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  promotionCard: {
    width: "92%",
    maxWidth: 360,
    borderRadius: 20,
    backgroundColor: "#12344a",
    padding: 18,
  },

  promotionTitle: {
    color: "#ffffff",
    fontSize: 19,
    fontWeight: "900",
    textAlign: "center",
    marginBottom: 10,
  },

  promotionButton: {
    minHeight: 54,
    borderRadius: 12,
    backgroundColor: "#1d4f68",
    marginTop: 8,
    paddingHorizontal: 15,
    flexDirection: "row",
    alignItems: "center",
  },

  promotionSymbol: {
    color: "#ffffff",
    fontSize: 30,
    width: 48,
    textAlign: "center",
  },

  promotionLabel: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
  },
});
