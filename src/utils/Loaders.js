import React from "react";
import CircularProgress from "@mui/material/CircularProgress";
import { styled, keyframes } from "@mui/system";
import Box from "@mui/material/Box";

const rotate = keyframes`
  0% { transform: rotate(0deg);}
  100% { transform: rotate(360deg);}
`;

// Создаем стилизованный CircularProgress с кастомной анимацией и стилем, как в Win10
const Spinner = styled(CircularProgress)(({ theme }) => ({
    color: "#00adef", // Цвет Windows 10
    animationDuration: "1.2s",
    "& .MuiCircularProgress-svg": {
        transformOrigin: "center center",
        animation: `${rotate} 1.2s linear infinite`,
    },
    "& .MuiCircularProgress-circle": {
        strokeLinecap: "round", // Закругленные концы линий
    },
}));

export default function Loader({text}) {
    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100vh',
                // transition: "background 0.5s ease",
                flexDirection: "column"
                // background: '#002743'
            }}
        >
        <Spinner
            size={60}
            thickness={5}
            variant="indeterminate"
        />

    <h1 style={{color: "white"}}>{text}</h1>
        </Box>
    );
}
