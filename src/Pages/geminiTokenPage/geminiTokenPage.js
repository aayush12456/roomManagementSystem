import AnotherHeader from "../../components/common/anotherHeader/anotherHeader"
import GeminiToken from "../../components/geminiToken/geminiToken"

const GeminiTokenPage=({route})=>{
return (
    <>
    <AnotherHeader  edit={route} />
    <GeminiToken/>
    </>
)
}
export default GeminiTokenPage