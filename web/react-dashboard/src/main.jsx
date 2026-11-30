import React from "react";
import { createRoot } from "react-dom/client";
import Dashboard from "./Dashboard.jsx";
import "./index.css";
const token=localStorage.getItem("fg_token");
const refresh=localStorage.getItem("fg_refresh");
if(!token&&!refresh){window.location.replace("/login.html");}
else{createRoot(document.getElementById("root")).render(<React.StrictMode><Dashboard/></React.StrictMode>);}
