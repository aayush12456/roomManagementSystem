
import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  roomRequest: null,
  advanceDateRequest: null,
  advanceRoomRequest: null,
  activeRoom: null,
  modalOpened: false,
  advanceModalOpened: false,

  pickerSelection: null,
  fieldRequest: null,
  fieldAnswer: null,
  totalGuestsInput: null,
  manualSelectionActive: false,

  idTypeSelection: null,
  focusedField: null,
  activeField: null,
  roomValidationError: null,
  retryTrigger: null,
  // Voice Assistant UI state
  recognizing: false,
  processing: false,
  transcript: "",
  assistantReply: "Namaste! Aap kya karna chahte hain?",
  speechLanguage: "hi-IN",
};

const voiceCheckinSlice = createSlice({
  name: "voiceCheckin",

  initialState,

  reducers: {
    // Voice assistant ne room number identify kiya
    requestRoom(state, action) {
      state.roomRequest = action.payload;
      state.advanceRoomRequest = null;
      state.activeRoom = null;
      state.modalOpened = false;
      state.advanceModalOpened = false;
      state.fieldRequest = null;
      state.fieldAnswer = null;
      state.activeField = null;
      state.roomValidationError = null;
    },

    setAdvanceDateRequest(state, action) {
      state.advanceDateRequest = action.payload;
    },

    requestAdvanceRoom(state, action) {
      state.advanceRoomRequest = action.payload;
      state.roomRequest = null;
      state.activeRoom = null;
      state.modalOpened = false;
      state.advanceModalOpened = false;
      state.fieldRequest = null;
      state.fieldAnswer = null;
      state.activeField = null;
      state.roomValidationError = null;
    },

    // Room modal open hone par
    roomModalOpened(state, action) {
      state.activeRoom = action.payload;
      state.modalOpened = true;
      state.advanceModalOpened = false;
      state.roomValidationError = null;
    },

    advanceModalOpened(state, action) {
      state.activeRoom = action.payload;
      state.advanceModalOpened = true;
      state.modalOpened = false;
      state.roomValidationError = null;
    },

    setRoomValidationError(state, action) {
      state.roomValidationError = {
        ...action.payload,
        timestamp: Date.now(),
      };
    },

    clearRoomValidationError(state) {
      state.roomValidationError = null;
    },


    

    // Assistant kis field ka answer chahta hai
    requestField(state, action) {
      state.fieldRequest = action.payload;
      state.fieldAnswer = null;
    },

    // User ka voice answer
    submitFieldAnswer(state, action) {
      state.fieldAnswer = action.payload;
    },

    // Current answer clear karna
    clearFieldAnswer(state) {
      state.fieldAnswer = null;
    },
    pickerSelected(state, action) {
      state.pickerSelection = action.payload;
    },
    
    clearPickerSelection(state) {
      state.pickerSelection = null;
    },


    pauseForManualSelection(state) {
      state.manualSelectionActive = true;
    },
    
    resumeAfterManualSelection(state) {
      state.manualSelectionActive = false;
    },

    idTypeSelected(state, action) {
      state.idTypeSelection = action.payload;
    },
    
    clearIdTypeSelection(state) {
      state.idTypeSelection = null;
    },
totalGuestsEntered(state, action) {
  state.totalGuestsInput = action.payload;
},

clearTotalGuestsInput(state) {
  state.totalGuestsInput = null;
},
focusField(state, action) {
  state.focusedField = {
    payload: action.payload,
    timestamp: Date.now(),
  };
},
clearFocusedField(state) {
  state.focusedField = null;
},
setActiveField(state, action) {
  state.activeField = {
    ...action.payload,
    timestamp: Date.now(),
  };
},
clearActiveField(state) {
  state.activeField = null;
},
retryCurrentStep(state) {
  state.retryTrigger = Date.now();
},
clearRetryTrigger(state) {
  state.retryTrigger = null;
},
    // Voice Assistant UI update
    updateAssistantUI(state, action) {
      Object.assign(state, action.payload);
    },

    // Speech language update
    setSpeechLanguage(state, action) {
      state.speechLanguage = action.payload;
    },

    // Voice Check-In process reset
    resetVoiceCheckin() {
      return initialState;
    },
  },
});

export const voiceCheckinActions = voiceCheckinSlice.actions;

export default voiceCheckinSlice.reducer;
