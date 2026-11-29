import React from "react";
import { View, Pressable } from "react-native";
import { Icon } from "react-native-paper";
import { useDispatch } from "react-redux";
import { voiceToggleActions } from "../../Redux/Slice/voiceToggleSlice/voiceToggleSlice";

const VoiceAssistant = () => {
  const dispatch = useDispatch();

  const voiceClickHandler = () => {
    dispatch(voiceToggleActions.voiceAssistToggle());
  };

  return (
    <View
      style={{
        position: "absolute",
        bottom: 30,
        right: 20,
        zIndex: 99999,
        elevation: 10,
      }}
    >
      <Pressable
        onPress={voiceClickHandler}
        style={{
          width: 60,
          height: 60,
          borderRadius: 30,
          backgroundColor: "#6A64F8",
          justifyContent: "center",
          alignItems: "center",
          elevation: 8,
        }}
      >
        <Icon
          source="microphone"
          size={30}
          color="#FFFFFF"
        />
      </Pressable>
    </View>
  );
};

export default VoiceAssistant;