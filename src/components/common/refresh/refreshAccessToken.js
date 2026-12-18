
import React, { useState } from "react";
import { Modal, View } from "react-native";
import { Button, Text } from "react-native-paper";
import axios from "axios";
import * as SecureStore from "expo-secure-store";
import { BASE_URL } from "../../../Redux/axios/config";

let showExpiredModal = null;

const LOGIN_KEY = "loginOtpObj";

// Session expired modal trigger
export const showSessionExpired = () => {
  showExpiredModal?.(true);
};

// Latest tokens get karo
export const getTokens = async () => {
  const data = await SecureStore.getItemAsync(LOGIN_KEY);
  const loginObj = data ? JSON.parse(data) : {};

  return {
    accessToken: loginObj.token,
    refreshToken: loginObj.refreshToken,
  };
};

// Token refresh
const refreshTokenAPI = async (refreshToken) => {
  try {
    const response = await axios.post(
      `${BASE_URL}/hotel/refreshAccessToken`,
      { refreshToken }
    );

    const loginData = await SecureStore.getItemAsync(LOGIN_KEY);
    const oldData = loginData ? JSON.parse(loginData) : {};

    const updatedData = {
      ...oldData,
      token: response.data.token,
      refreshToken: response.data.refreshToken,
    };

    await SecureStore.setItemAsync(
      LOGIN_KEY,
      JSON.stringify(updatedData)
    );

    return response.data.token;

  } catch (error) {
    if (
      error.response?.status === 401 ||
      error.response?.status === 403
    ) {
      showSessionExpired();
      return null;
    }

    throw error;
  }
};

// Common API function
export const apiRequest = async (config, fallbackRefreshToken) => {
  const tokens = await getTokens();

  let accessToken = tokens.accessToken;

  if (!accessToken) {
    showSessionExpired();
    return null;
  }

  const makeRequest = (token) => {
    const requestData =
      typeof config.data === "function"
        ? config.data(token)
        : config.data;

    return axios({
      ...config,
      data: requestData,
      headers: {
        ...config.headers,
        Authorization: `Bearer ${token}`,
      },
    });
  };

  try {
    return await makeRequest(accessToken);

  } catch (error) {
    if (error.response?.status !== 401) {
      throw error;
    }

    const refreshToken =
      tokens.refreshToken || fallbackRefreshToken;

    if (!refreshToken) {
      showSessionExpired();
      return null;
    }

    const newToken = await refreshTokenAPI(refreshToken);

    if (!newToken) return null;

    // Retry API with new access token
    return await makeRequest(newToken);
  }
};

// Session Expired Modal
export const SessionExpiredModal = ({
  navigationRef,
  onLogout,
}) => {
  const [visible, setVisible] = useState(false);

  React.useEffect(() => {
    showExpiredModal = setVisible;

    return () => {
      showExpiredModal = null;
    };
  }, []);

  const logout = async () => {
    await SecureStore.deleteItemAsync(LOGIN_KEY);
    await SecureStore.deleteItemAsync("otpData");

    setVisible(false);
    onLogout?.();

    if (navigationRef?.isReady()) {
      navigationRef.reset({
        index: 0,
        routes: [{ name: "LoginPage" }],
      });
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "rgba(0,0,0,0.5)",
      }}>
        <View style={{
          backgroundColor: "white",
          padding: 25,
          borderRadius: 12,
          width: "85%",
          alignItems: "center",
        }}>
          <Text style={{ fontSize: 20, fontWeight: "bold" }}>
            Session Expired
          </Text>

          <Text style={{ marginTop: 10 }}>
            Your session has expired. Please login again.
          </Text>

          <Button
            mode="contained"
            buttonColor="#007BFF"
            style={{ marginTop: 20 }}
            onPress={logout}
          >
            Logout
          </Button>
        </View>
      </View>
    </Modal>
  );
};

export default SessionExpiredModal;
