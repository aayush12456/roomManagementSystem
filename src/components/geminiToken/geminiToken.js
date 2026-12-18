import { TextInput,Button,Text } from 'react-native-paper';
import { View,ActivityIndicator } from 'react-native';
import { useState,useEffect } from "react";
import { BASE_URL } from "../../Redux/axios/config";
import axios from "axios";
const GeminiToken=()=>{
    const [geminiText,setGeminiText]=useState('')
    const [loading, setLoading] = useState(false);
  
const addGeminiTokenHandler = async () => {
  setLoading(true);

  const geminiObj = {
    id: 1,
    token: geminiText
  };

  try {
    const response = await axios.post(
      `${BASE_URL}/hotel/addGeminiApi/${geminiObj.id}`,
      geminiObj
    );

    // console.log("response in grmini", response.data);

  } catch (error) {
    console.error("Error in Add/Update Staff", error.message);

  } finally {
    setLoading(false);
  }
};

const id = 1;

useEffect(() => {
  const getGeminiToken = async () => {
    try {
      const response = await axios.get(
        `${BASE_URL}/hotel/getGeminiApi/${id}`
      );

      // console.log("Gemini GET response:", response.data);

      setGeminiText(
        response.data.geminiObj?.geminiKey || ''
      );

    } catch (error) {
      console.error("Error fetching Gemini Token:", error.message);
    }
  };

  getGeminiToken();
}, []);

    return (
        <>
          <View style={{ paddingHorizontal: 16,marginTop:70 }}>
        <TextInput
          label="Enter Gemini Token"
          mode="outlined"
          onChangeText={(text) => setGeminiText(text)}
          value={geminiText}
        />
        </View>

        <View style={{ width: '100%', overflow: 'hidden' }}>
        <Button
  mode="contained"
  disabled={loading}
  style={{
    height: 50,
    borderRadius: 11,
    justifyContent: 'center',
    marginTop: 20,
    marginLeft: 12,
    fontSize: 16,
    marginRight: 20,
    backgroundColor: "#007BFF", // force color
    // opacity:loading ? 0.8 : 1, // disabled feel
  }}
  contentStyle={{ height: 50 }}
  onPress={addGeminiTokenHandler}
>
  {loading ? (
    <View style={{ flexDirection: "row", alignItems: "center",gap:4 }}>
<ActivityIndicator size="small" color="#ffffff" style={{marginLeft:-12}} />
      <Text style={{ color: "#ffffff",textAlign:'center',fontWeight:'600' }}>Adding...</Text>
    </View>
  ) : (
    "Add Gemini Token"
  )}
</Button>
      </View>
        </>
    )
    }
    export default GeminiToken