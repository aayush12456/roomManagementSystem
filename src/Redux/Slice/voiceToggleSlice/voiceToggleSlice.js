import { createSlice } from "@reduxjs/toolkit";

const voiceToggleSlice = createSlice({
  name: "voiceToggle",
  initialState: {
    voiceToggle: false,
  },
  reducers: {
    voiceAssistToggle(state){
        state.voiceToggle = !state.voiceToggle;
      
    },
    closeVoiceAssist(state) {
      state.voiceToggle = false;
    },
  },
});

export const voiceToggleActions = voiceToggleSlice.actions
export default voiceToggleSlice.reducer