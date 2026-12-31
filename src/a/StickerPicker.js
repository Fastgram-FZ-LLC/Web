import React, {useEffect, useState} from "react";
import Popper from "@mui/material/Popper";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import DropTransition from "./DropTransition";
import StickerView from "./StickerView";
import {fetchStickerPack, fetchStickerPacks} from "../utils/Stickers";
import "./css/sticker-picker.css";

// Панель стикеров над полем ввода: сверху паки, ниже стикеры выбранного.
export default function StickerPicker({anchorEl, open, onClose, onSelect}) {
    const [packs, setPacks] = useState(null);
    const [failed, setFailed] = useState(false);
    const [packId, setPackId] = useState(null);
    const [pack, setPack] = useState(null);

    useEffect(() => {
        if (!open) return;
        let alive = true;
        setFailed(false);
        fetchStickerPacks().then((list) => alive && setPacks(list)).catch(() => alive && setFailed(true));
        return () => {
            alive = false;
        };
    }, [open]);

    const current = packs?.find((p) => p.id === packId) || packs?.[0] || null;
    useEffect(() => {
        if (!current) return undefined;
        let alive = true;
        setPack(null);
        fetchStickerPack(current.id).then((value) => alive && setPack(value)).catch(() => alive && setFailed(true));
        return () => {
            alive = false;
        };
    }, [current?.id]);

    return (
        <Popper
            open={open}
            anchorEl={anchorEl}
            placement="top-start"
            className="sticker-picker-popper"
            transition
            modifiers={[
                {name: "offset", options: {offset: [-8, 14]}},
                {name: "preventOverflow", options: {padding: 8}},
            ]}
        >
            {({TransitionProps}) => (
                <DropTransition {...TransitionProps} className="sticker-picker-drop" exitAnimationName="fg-drop-up-clip-out">
                    <div className="sticker-picker-glass" aria-hidden="true"/>
                    <ClickAwayListener onClickAway={(event) => {
                        if (anchorEl?.contains(event.target)) return;
                        onClose();
                    }}>
                        <div className="sticker-picker" role="dialog" aria-label="Stickers">
                            {packs === null && (
                                <div className="sticker-picker-note">
                                    {failed ? <button type="button" onClick={() => fetchStickerPacks(true).then(setPacks).catch(() => {})}>Could not load. Try again</button> : "Loading…"}
                                </div>
                            )}
                            {packs && packs.length === 0 && <div className="sticker-picker-note">No stickers yet</div>}
                            {packs && packs.length > 0 && (
                                <>
                                    <div className="sticker-picker-tabs">
                                        {packs.map((p) => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                title={p.title}
                                                className={`sticker-picker-tab${p.id === current?.id ? " is-on" : ""}`}
                                                onClick={() => setPackId(p.id)}
                                            >
                                                {p.cover && <StickerView sticker={{pack_id: p.id, sticker_id: p.cover.id, format: p.cover.format}} size={32} loop={false}/>}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="sticker-picker-title">{pack?.title || current?.title}</div>
                                    <div className="sticker-picker-grid">
                                        {pack?.stickers?.map((s) => {
                                            const ref = {pack_id: pack.id, sticker_id: s.id, emoji: s.emoji, format: s.format, width: s.width, height: s.height};
                                            return (
                                                <button key={s.id} type="button" className="sticker-picker-item" onClick={() => onSelect(ref)}>
                                                    <StickerView sticker={ref} size={72} loop={false}/>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </>
                            )}
                        </div>
                    </ClickAwayListener>
                </DropTransition>
            )}
        </Popper>
    );
}
