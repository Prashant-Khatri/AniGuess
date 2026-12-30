import {Schema, model} from 'mongoose'
import { CharacterBotPool } from '../lib/botManager.js';

export interface ICharacter{
    characterName : string;
    animeNameEnglish : string;
    alternateName : string[];
    imageUrl : string;
    hint1 : string;
    hint2 : string;
    botGuesses? : CharacterBotPool;
}

const characterSchema = new Schema<ICharacter>({
    characterName: {
        type: String,
        required: true
    },
    animeNameEnglish: {
        type: String,
        required: true
    },
    alternateName: {
        type: [String],
        default: []
    },
    imageUrl: {
        type: String,
        required: true
    },
    hint1: {
        type: String,
        required: true
    },
    hint2: {
        type: String,
        required: true
    },
    botGuesses: {
        phase1: { type: [String], default: [] },
        phase2: { type: [String], default: [] },
        phase3: { type: [String], default: [] },
        reactions: { type: [String], default: [] },
        correct: { type: [String], default: [] }
    }
}, { timestamps: true });

export const Character=model<ICharacter>('Character',characterSchema)


