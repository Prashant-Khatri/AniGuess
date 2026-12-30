import { Server } from "socket.io";
import { redis } from "../config/redis.js";
import { IPlayers } from "../controllers/room.controllers.js";

export type BotPhase = 0 | 1 | 2 | 3;

export interface CharacterBotPool {
  phase1: string[];    
  phase2: string[];  
  phase3: string[];    
  reactions: string[]; 
  correct: string[];
}

export interface BotConfig {
  userId: string;
  userName: string;
  minDelayMs: number;
  maxDelayMs: number;
  accuracyByPhase: Record<1 | 2 | 3, number>;
  reactionChance: number;
}

interface BotState extends BotConfig {
  hasGuessedCorrectly: boolean;
  guessTimer?: NodeJS.Timeout;
  reactionTimer?: NodeJS.Timeout;
}

const LOBBY_REACTIONS = [
  "super excited, this is gonna be fun!",
  "ready when you are!",
  "let's see who knows anime best",
  "hope we get some classics today",
  "gl hf everyone!",
  "I've been practicing all week for this",
  "start the game already!",
  "first time playing with you, let's go!",
  "my anime knowledge is peaking today",
  "ready to guess!",
];

export const DEFAULT_BOTS: BotConfig[] = [
  {
    userId: "bot-1",
    userName : "Otaku_Kai",
    minDelayMs: 3000,
    maxDelayMs: 5500,
    accuracyByPhase: { 1: 0.04, 2: 0.18, 3: 0.55 },
    reactionChance: 0.5,
  },
  {
    userId: "bot-2",
    userName : "ShonenEnjoyer",
    minDelayMs: 3800,
    maxDelayMs: 6800,
    accuracyByPhase: { 1: 0.02, 2: 0.12, 3: 0.45 },
    reactionChance: 0.4,
  },
  {
    userId: "bot-3",
    userName : "WeebSensei",
    minDelayMs: 4800,
    maxDelayMs: 8200,
    accuracyByPhase: { 1: 0.08, 2: 0.30, 3: 0.72 },
    reactionChance: 0.35,
  },
  {
    userId: "bot-4",
    userName : "RamenSlayer",
    minDelayMs: 3200,
    maxDelayMs: 6000,
    accuracyByPhase: { 1: 0.01, 2: 0.08, 3: 0.32 },
    reactionChance: 0.6,
  },
];

const randomBetween = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

export class BotManager {
  private io: Server;
  public readonly roomId: string;
  private bots: BotState[];

  private currentPhase: BotPhase = 0;
  private isRoundActive = false;

  private pool: CharacterBotPool = {
    phase1: [],
    phase2: [],
    phase3: [],
    reactions: [],
    correct: [],
  };

  private usedGuesses = new Set<string>();
  private usedReactions = new Set<string>();
  private usedLobbyReactions = new Set<string>();

  constructor(
    io: Server,
    roomId: string,
    botConfigs: BotConfig[] = DEFAULT_BOTS
  ) {
    this.io = io;
    this.roomId = roomId;
    this.bots = botConfigs.map((cfg) => ({
      ...cfg,
      hasGuessedCorrectly: false,
    }));
    for (const bot of this.bots) {
      this.scheduleReaction(bot);
    }
  }

  public playAgain() {
    this.stopAllTimers();
    this.isRoundActive = false;
    this.currentPhase = 0;
    this.usedGuesses.clear();
    this.usedReactions.clear();
    this.usedLobbyReactions.clear();

    for (const bot of this.bots) {
      bot.hasGuessedCorrectly = false;
      this.scheduleReaction(bot);
    }
  }

  public startRound(pool: CharacterBotPool) {
    this.stopAllTimers();

    this.pool = {
      phase1: pool.phase1 || [],
      phase2: pool.phase2 || [],
      phase3: pool.phase3 || [],
      reactions: pool.reactions || [],
      correct: pool.correct || [],
    };
    this.usedGuesses.clear();
    this.usedReactions.clear();

    this.currentPhase = 1;
    this.isRoundActive = true;

    for (const bot of this.bots) {
      bot.hasGuessedCorrectly = false;
      this.scheduleNextGuess(bot);
      this.scheduleReaction(bot); 
    }
  }

  public setPhase(phase: BotPhase) {
    this.currentPhase = phase;

    if (phase === 2 || phase === 3) {
      for (const bot of this.bots) {
        if (bot.reactionTimer) {
          clearTimeout(bot.reactionTimer);
          bot.reactionTimer = undefined;
        }
      }
    }
  }

  public stopRound() {
    this.isRoundActive = false;
    this.stopAllTimers();
  }

  public destroyBotSession() {
    this.stopRound();
    activeSessions.delete(this.roomId);
  }

  private stopAllTimers() {
    for (const bot of this.bots) {
      if (bot.guessTimer) {
        clearTimeout(bot.guessTimer);
        bot.guessTimer = undefined;
      }
      if (bot.reactionTimer) {
        clearTimeout(bot.reactionTimer);
        bot.reactionTimer = undefined;
      }
    }
  }

  private scheduleNextGuess(bot: BotState) {
    if (!this.isRoundActive || bot.hasGuessedCorrectly) return;
    if (this.currentPhase === 0) return;

    const delay = randomBetween(bot.minDelayMs, bot.maxDelayMs);

    bot.guessTimer = setTimeout(async () => {
      if (!this.isRoundActive || bot.hasGuessedCorrectly) return;
      if (this.currentPhase === 0) return;

      const guess = this.pickGuess(bot);
      if (guess) {
        const isCorrect = await this.submitGuess(bot.userId, this.roomId, guess);
        if (isCorrect) {
          this.setHasGuessedCorrectly(bot);
          return;
        }
      }

      this.scheduleNextGuess(bot);
    }, delay);
  }

  private scheduleReaction(bot: BotState) {
    if (this.currentPhase !== 0 && this.currentPhase !== 1) return;
    if (this.currentPhase === 1 && (!this.isRoundActive || bot.hasGuessedCorrectly)) return;

    const delay =
      this.currentPhase === 0
        ? randomBetween(3500, 9000)
        : randomBetween(4500, 11000);

    bot.reactionTimer = setTimeout(async () => {
      if (this.currentPhase !== 0 && this.currentPhase !== 1) return;
      if (this.currentPhase === 1 && (!this.isRoundActive || bot.hasGuessedCorrectly)) return;

      if (Math.random() < bot.reactionChance) {
        const text =
          this.currentPhase === 0
            ? this.pickLobbyReaction()
            : this.pickCharacterReaction();

        if (text) {
          await this.submitGuess(bot.userId, this.roomId, text);
        }
      }

      this.scheduleReaction(bot);
    }, delay);
  }

  private pickGuess(bot: BotState): string | null {
    const phase = this.currentPhase;
    if (phase === 0) return null;

    const correctProb = bot.accuracyByPhase[phase];
    const roll = Math.random();

    if (roll < correctProb && this.pool.correct.length > 0) {
      const correctPool = this.pool.correct;
      const pick = correctPool[Math.floor(Math.random() * correctPool.length)];
      return pick;
    }

    const wrongPools =
      phase === 1
        ? this.pool.phase1
        : phase === 2
        ? this.pool.phase2
        : this.pool.phase3;
    const available = wrongPools.filter(
      (g) => !this.usedGuesses.has(g.toLowerCase())
    );
    if (available.length > 0) {
      const pick = available[Math.floor(Math.random() * available.length)];
      this.usedGuesses.add(pick.toLowerCase());
      return pick;
    }

    return null;
  }

  private pickLobbyReaction(): string | null {
    const available = LOBBY_REACTIONS.filter((r) => !this.usedLobbyReactions.has(r));
    if (available.length === 0) return null;
    const pick = available[Math.floor(Math.random() * available.length)];
    this.usedLobbyReactions.add(pick);
    return pick;
  }

  private pickCharacterReaction(): string | null {
    const available = this.pool.reactions.filter((r) => !this.usedReactions.has(r));
    if (available.length === 0) return null;
    const pick = available[Math.floor(Math.random() * available.length)];
    this.usedReactions.add(pick);
    return pick;
  }

  private setHasGuessedCorrectly(bot: BotState) {
    bot.hasGuessedCorrectly = true;
    if (bot.guessTimer) {
      clearTimeout(bot.guessTimer);
      bot.guessTimer = undefined;
    }
    if (bot.reactionTimer) {
      clearTimeout(bot.reactionTimer);
      bot.reactionTimer = undefined;
    }
  }

  private async submitGuess(userId: string, roomId: string, guessText: string): Promise<boolean> {
    try {
      const roomKey = `room:${roomId}`;
      const playersHashKey = `${roomKey}:players`;
      const trimmedGuess = guessText.trim();
      const cleanedGuess = trimmedGuess.toLowerCase();

      const pipeline1 = redis.pipeline();
      pipeline1.hmget(roomKey, 'status', 'currentCharacterName', 'currentAnswer', 'alternateAnswer', 'timerEndsAt');
      pipeline1.hgetall(playersHashKey);
      const results1 = await pipeline1.exec();
      if (!results1) return false;

      const roomFields = results1[0][1] as (string | null)[];
      const playersRaw = (results1[1][1] as Record<string, string>) || {};

      const status = roomFields[0];
      const answer = roomFields[1];
      const animeName = roomFields[2];
      const alternateAnswerRaw = roomFields[3];
      const timerEndsAtStr = roomFields[4] || "0";

      if (status === 'intermission' || status === 'ended') return false;

      const playerRaw = playersRaw[userId];
      if (!playerRaw) return false;

      const player: IPlayers = JSON.parse(playerRaw);
      const alternateAnswer: string[] = JSON.parse((alternateAnswerRaw as string) || "[]");

      const isCorrect =
        trimmedGuess === ''
          ? false
          : cleanedGuess === answer?.toLowerCase() ||
            cleanedGuess === animeName?.toLowerCase() ||
            alternateAnswer.includes(cleanedGuess);

      if (isCorrect && !player.hasGuessed) {
        const timeLeftMs = parseInt(timerEndsAtStr) - Date.now();
        const secondsLeft = Math.max(0, Math.floor(timeLeftMs / 1000));
        if (secondsLeft === 0) return false;

        const earnedTurnScore = 100 + secondsLeft * 8;
        player.hasGuessed = true;
        player.turnScore = earnedTurnScore;
        player.score += earnedTurnScore;

        const updatedPlayerString = JSON.stringify(player);
        playersRaw[userId] = updatedPlayerString;

        const pipeline2 = redis.pipeline();
        pipeline2.hset(playersHashKey, userId, updatedPlayerString);
        await pipeline2.exec();

        this.io.to(roomId).emit('feed_message', {
          userName: "SYSTEM",
          systemMsg: true,
          message: `${player.userName} guessed the character correctly! 🎉 +${earnedTurnScore} pts`,
        });

        const allPlayers: IPlayers[] = Object.values(playersRaw).map((p) => JSON.parse(p));
        this.io.to(roomId).emit('room_state_update', allPlayers);
        return true;
      }

      this.io.to(roomId).emit('feed_message', {
        userName: player.userName,
        systemMsg: false,
        message: trimmedGuess,
      });
      return false;
    } catch (error) {
      if (error instanceof Error) {
        console.log("Failed to parse incoming bot guess :", error.message);
      }
      return false;
    }
  }
}

export const activeSessions = new Map<string, BotManager>();