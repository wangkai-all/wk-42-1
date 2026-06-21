import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Home from "@/pages/Home";

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dependency" element={<Home />} />
        <Route path="/diff" element={<Home />} />
      </Routes>
    </Router>
  );
}
