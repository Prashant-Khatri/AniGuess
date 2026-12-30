import { EndGameData, IntermissionData } from "@/app/room/[roomId]/page";
import { IPlayers } from "@/components/DisplayScreen";
import { FeedMessage } from "@/components/LiveFeedPanel";
import { AVATARS } from "@/lib/avatar";
import { socket } from "@/lib/socket";
import axios, { AxiosError } from "axios";
import { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { create } from "zustand";

interface GameStore {
  hostName: string;
  setHostName: (name: string) => void;
  avatarUrl: string;
  setAvatarUrl: (url: string) => void;
  adminId: string;
  setAdminId: (id: string) => void;
  isAdmin: boolean;
  setIsAdmin: (isAdmin: boolean) => void;
  status: string;
  setStatus: (status: string) => void;
  intermissionData: IntermissionData | null;
  setIntermissionData: (data: IntermissionData | null) => void;
  endGameData: EndGameData | null;
  setEndGameData: (data: EndGameData | null) => void;
  showAnswerPhase: boolean;
  setShowAnswerPhase: (show: boolean) => void;
  isBotGame : boolean;
  setIsBotGame : (flag : boolean)=>void;
  round: number;
  setRound: (round: number | ((prev: number) => number)) => void;
  imageUrl: string;
  setImageUrl: (url: string) => void;
  hint1: string;
  setHint1: (hint: string) => void;
  hint2: string;
  setHint2: (hint: string) => void;
  remainingTime: number;
  setRemainingTime: (time: number | ((prev: number) => number)) => void;
  takenAvatars: number[];
  setTakenAvatars: (avatars: number[]) => void;
  roomError: string;
  setRoomError: (error: string) => void;
  checkTakenAvatars: (roomId: string) => Promise<void>;
  feedMessagesCollection: FeedMessage[];
  setFeedMessagesCollection: (messages: FeedMessage[] | ((prev: FeedMessage[]) => FeedMessage[])) => void;
  players: IPlayers[];
  setPlayers: (players: IPlayers[]) => void;
  getAdminIdandAvatar : (targetRoomId: string)=>Promise<void>,
  totalRounds : number;
  imagesInOneRound : number;
  maxPlayers : number;
  guessTime : number;
  setTotalRounds : (rounds : number)=>void;
  setImagesInOneRound : (images : number)=>void;
  setGuessTime : (time : number)=>void;
  setMaxPlayers : (players : number)=>void;
  hasReadiedUp : boolean;
  setHasReadiedUp : (flag : boolean)=>void;
  isRefreshing : boolean;
  setIsRefreshing : (flag : boolean)=>void;
  verifyEntry : (roomId : string,userId : string,router : AppRouterInstance)=>Promise<void>;
  isValidating : boolean;
}

const BACKEND_URL=process.env.NEXT_PUBLIC_SOCKET_URL!

export const useGameStore = create<GameStore>()((set) => ({
  hostName: "",
  avatarUrl: "",
  adminId: "",
  isAdmin: false,
  status: "lobby",
  intermissionData: null,
  endGameData: null,
  showAnswerPhase: true,
  isBotGame : false,
  round: 1,
  imageUrl: "",
  hint1: "",
  hint2: "",
  remainingTime: 20,
  takenAvatars: [],
  roomError: "",
  feedMessagesCollection: [],
  players: [],
  totalRounds : 3,
  maxPlayers : 8,
  guessTime : 20,
  imagesInOneRound : 5,
  hasReadiedUp : false,
  isRefreshing : false,
  isValidating : true,

  setHostName: (name) => set({ hostName: name }),
  setAvatarUrl: (url) => set({ avatarUrl: url }),
  setAdminId: (id) => set({ adminId: id }),
  setIsAdmin: (isAdmin) => set({ isAdmin }),
  setStatus: (status) => set({ status }),
  setIntermissionData: (intermissionData) => set({ intermissionData }),
  setEndGameData: (endGameData) => set({ endGameData }),
  setShowAnswerPhase: (showAnswerPhase) => set({ showAnswerPhase }),
  setIsBotGame : (flag : boolean)=>{
    set({
      isBotGame : flag
    })
  },
  setRound: (round) =>
    set((state) => ({
      round: typeof round === "function" ? round(state.round) : round,
    })),
  setImageUrl: (imageUrl) => set({ imageUrl }),
  setHint1: (hint1) => set({ hint1 }),
  setHint2: (hint2) => set({ hint2 }),
  setRemainingTime: (remainingTime) =>
    set((state) => ({
      remainingTime: typeof remainingTime === "function" ? remainingTime(state.remainingTime) : remainingTime,
    })),
  setTakenAvatars: (takenAvatars) => set({ takenAvatars }),
  setRoomError: (roomError) => set({ roomError }),
  setFeedMessagesCollection: (messages) =>
    set((state) => ({
      feedMessagesCollection:
        typeof messages === "function" ? messages(state.feedMessagesCollection) : messages,
    })),
  setPlayers: (players) => set({ players }),
  setGuessTime : (time : number)=>set({guessTime : time}),
  setImagesInOneRound : (images : number)=>set({imagesInOneRound : images}),
  setMaxPlayers : (players : number)=>set({maxPlayers : players}),
  setTotalRounds : (rounds : number)=>set({totalRounds : rounds}),
  setHasReadiedUp : (flag : boolean)=>set({hasReadiedUp : flag}),
  setIsRefreshing : (flag : boolean)=>set({isRefreshing : flag}),

  checkTakenAvatars: async (roomId: string) => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/taken-avatars/${roomId}`);
      const numericAvatars = res.data.takenAvatars.map((id: string) => Number(id));
      set({ takenAvatars: numericAvatars, roomError: "" });
    } catch (error) {
      const axiosError = error as AxiosError;
      console.log(axiosError.response?.data)
      set({ roomError: axiosError.message, takenAvatars: [] });
    }
  },
  getAdminIdandAvatar : async (targetRoomId: string) => {
    set({ isAdmin: false });
    try {
      const res = await axios.get(`${BACKEND_URL}/api/get-admin/${targetRoomId}`);
      const { adminId, avatarId, userName } = res.data;
      const foundAvatar = AVATARS.find((a) => a.id === Number(avatarId));
      const fallbackUrl = "https://api.dicebear.com/7.x/bottts/svg?seed=host";
      set({
        adminId,
        hostName: userName,
        avatarUrl: foundAvatar ? foundAvatar.imageUrl : fallbackUrl,
        isAdmin: adminId === socket.id
      });
    } catch (error) {
      console.log("Failed to sync structural room admin vectors.");
    }
  },
  verifyEntry : async(roomId : string,userId : string,router : AppRouterInstance)=>{
    set({isValidating : true})
    try {
      const res=await axios.post(`${BACKEND_URL}/api/verify-entry`,{
        roomId,
        userId
      })
      if(res.status===200){
        set({isValidating : false})
      }
    } catch (error) {
      const axiosError=error as AxiosError
      console.log("Error in verifying entry : ",axiosError.response?.data)
      router.push('/')
    }
  }
}));