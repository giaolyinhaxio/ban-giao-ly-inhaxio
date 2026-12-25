"use strict";

const HomeCalendar = (() => {
    const el = id => document.getElementById(id);
    const table = el("hc-table");
    const body = el("hc-body");
    const status = el("hc-status");
    const edit = el("hc-edit");
    const dialog = el("hc-dialog");
    const form = el("hc-form");
    const editor = el("hc-editor");
    const error = el("hc-error");
    const year = el("hc-year");
    const start = el("hc-start");
    const end = el("hc-end");
    const merge = el("hc-merge");

    const kinds = [
        ["normal", "Ngày thường"],
        ["study", "Học Giáo lý"],
        ["rest", "Nghỉ học"],
        ["event", "Sự kiện"]
    ];

    let saved = null;
    let draft = null;
    let draftRevision = null;
    let busy = false;
    let editEpoch = 0;

    const admin = () => state.user?.role === "admin";
    const copy = value => JSON.parse(JSON.stringify(value));
    const pad = value => String(value).padStart(2, "0");

    function node(tag, text = "", className = "") {
        const item = document.createElement(tag);
        item.textContent = text;
        item.className = className;
        return item;
    }

    function setError(message) {
        error.textContent = message;
        error.hidden = !message;
    }

    function sundays(y, first, last) {
        const result = [];

        for (let month = first; month <= last; month++) {
            const total = new Date(Date.UTC(y, month, 0)).getUTCDate();

            for (let day = 1; day <= total; day++) {
                if (new Date(Date.UTC(y, month - 1, day)).getUTCDay() === 0) {
                    result.push(`${y}-${pad(month)}-${pad(day)}`);
                }
            }
        }

        return result;
    }

    function sync(path) {
        edit.hidden = !admin();
        edit.disabled = busy || !saved;

        if (dialog.open && (!admin() || path !== "trang-chu")) {
            dialog.close();
        }
    }

    function draw() {
        if (!saved) return;

        const data = saved.data;
        body.replaceChildren();

        el("hc-caption").textContent =
            `Lịch Chúa nhật tháng ${data.start_month}–${data.end_month}/${data.year}`;

        for (let month = data.start_month; month <= data.end_month; month++) {
            const days = data.days.filter(
                day => Number(day.date.slice(5, 7)) === month
            );

            const tr = document.createElement("tr");
            const heading = node("th", `Tháng ${month}`);
            heading.scope = "row";
            tr.append(heading);

            for (let index = 0; index < days.length;) {
                const current = days[index];
                let span = 1;

                if (data.merge_rest && current.kind === "rest") {
                    while (
                        index + span < days.length &&
                        days[index + span].kind === "rest" &&
                        days[index + span].note.trim() === current.note.trim()
                    ) {
                        span++;
                    }
                }

                const cell = document.createElement("td");
                cell.colSpan = span;
                cell.dataset.week = span > 1
                    ? `Tuần ${index + 1}–${index + span}`
                    : `Tuần ${index + 1}`;

                if (current.kind === "study") {
                    cell.classList.add("home-calendar-study");
                    cell.append(node("span", "Học Giáo lý", "home-calendar-sr"));
                }

                if (current.kind === "rest") {
                    cell.classList.add("home-calendar-vacation");
                }

                if (span > 1) {
                    cell.classList.add("hc-merged");
                    cell.append(
                        node("span", current.note || "Nghỉ học"),
                        node(
                            "span",
                            `Từ ${current.date} đến ${days[index + span - 1].date}`,
                            "home-calendar-sr"
                        )
                    );
                } else {
                    cell.append(node("strong", Number(current.date.slice(8))));

                    if (current.note) {
                        cell.append(node("span", current.note));
                    }

                    if (current.kind === "rest" && !/nghỉ/i.test(current.note)) {
                        cell.append(node("span", "Nghỉ học", "hc-rest-label"));
                    }
                }

                tr.append(cell);
                index += span;
            }

            for (let index = days.length; index < 5; index++) {
                tr.append(node("td", "", "home-calendar-empty"));
            }

            body.append(tr);
        }

        table.hidden = false;
        status.hidden = true;
    }

    async function load() {
        try {
            const incoming = await cloudFetch(
                "/rest/v1/rpc/giaoly_home_calendar_get",
                {},
                null
            );

            if (!incoming?.data || !Array.isArray(incoming.data.days)) {
                throw Error("Chưa có dữ liệu lịch.");
            }

            saved = incoming;
            draw();
        } catch (err) {
            status.textContent = `Không tải được lịch: ${err.message}`;
            status.hidden = false;
        }

        sync(location.hash.slice(1) || "trang-chu");
    }

    function drawEditor() {
        editor.replaceChildren();
        let previousMonth = "";

        for (const day of draft.days) {
            const month = day.date.slice(5, 7);

            if (month !== previousMonth) {
                editor.append(node("h3", `Tháng ${Number(month)}/${draft.year}`));
                previousMonth = month;
            }

            const row = node("div", "", "hc-edit-day");
            const dateLabel =
                `${day.date.slice(8)}/${month}/${draft.year}`;

            const date = node("strong", `CN ${dateLabel}`);
            const type = document.createElement("select");

            for (const [value, label] of kinds) {
                type.append(new Option(label, value));
            }

            type.value = day.kind;
            type.setAttribute("aria-label", `Loại lịch ngày ${dateLabel}`);
            type.addEventListener("change", () => {
                day.kind = type.value;
            });

            const note = document.createElement("textarea");
            note.rows = 2;
            note.maxLength = 500;
            note.value = day.note;
            note.placeholder = "Ghi chú, ví dụ: Nghỉ hè";
            note.setAttribute("aria-label", `Ghi chú ngày ${dateLabel}`);
            note.addEventListener("input", () => {
                day.note = note.value;
            });

            row.append(date, type, note);
            editor.append(row);
        }
    }

    function readRange() {
        const y = Number(year.value);
        const first = Number(start.value);
        const last = Number(end.value);

        if (
            !Number.isInteger(y) || y < 2000 || y > 2200 ||
            first < 1 || last > 12 || first > last
        ) {
            throw Error("Kiểm tra năm và khoảng tháng.");
        }

        return { y, first, last };
    }

    function applyRange() {
        if (!draft || busy) return;
        setError("");

        try {
            const { y, first, last } = readRange();
            const dates = sundays(y, first, last);
            const retained = new Set(dates);
            const removed = draft.days.some(
                day => !retained.has(day.date)
                    && (day.kind !== "normal" || day.note.trim())
            );

            if (
                removed &&
                !window.confirm(
                    "Khung lịch mới sẽ bỏ một số ngày đã có nội dung khỏi bản đang sửa. Tiếp tục?"
                )
            ) return;

            const existing = new Map(draft.days.map(day => [day.date, day]));

            draft.year = y;
            draft.start_month = first;
            draft.end_month = last;
            draft.days = dates.map(date =>
                existing.get(date) || { date, kind: "normal", note: "" }
            );

            drawEditor();
        } catch (err) {
            setError(err.message);
        }
    }

    function openEditor() {
        if (!admin() || !saved || busy) return;

        editEpoch++;
        draft = copy(saved.data);
        draftRevision = saved.revision;
        year.value = draft.year;
        start.value = draft.start_month;
        end.value = draft.end_month;
        merge.checked = draft.merge_rest;
        setError("");
        drawEditor();
        dialog.showModal();
    }

    function setBusy(value) {
        busy = value;

        form.querySelectorAll("input, select, textarea, button")
            .forEach(control => {
                control.disabled = value;
            });

        el("hc-save").textContent = value ? "Đang lưu…" : "Lưu lịch";
        edit.disabled = value || !saved;
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (busy || !draft || !admin()) return;

        setError("");

        try {
            const { y, first, last } = readRange();

            if (
                y !== draft.year ||
                first !== draft.start_month ||
                last !== draft.end_month
            ) {
                throw Error("Nhấn “Cập nhật khung lịch” trước khi lưu.");
            }
        } catch (err) {
            setError(err.message);
            return;
        }

        draft.merge_rest = merge.checked;
        const payload = copy(draft);
        const revision = draftRevision;
        const current = editEpoch;
        const userId = state.user.id;

        setBusy(true);

        try {
            const token = await cloudToken();
            if (!token) throw Error("Vui lòng đăng nhập lại.");

            const result = await cloudFetch(
                "/rest/v1/rpc/giaoly_home_calendar_save",
                { p_revision: revision, p_data: payload },
                token
            );

            if (
                current !== editEpoch ||
                state.user?.id !== userId
            ) return;

            saved = result;
            draw();
            dialog.close();
            notify("Đã lưu lịch trang chủ.");
        } catch (err) {
            if (current === editEpoch && dialog.open) {
                setError(err.message);
            }
        } finally {
            setBusy(false);
            sync(location.hash.slice(1) || "trang-chu");
        }
    });

    dialog.addEventListener("cancel", event => {
        if (busy) event.preventDefault();
    });

    dialog.addEventListener("click", event => {
        if (busy && event.target.closest("[data-close-dialog]")) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);

    dialog.addEventListener("close", () => {
        editEpoch++;
        draft = null;
        draftRevision = null;
        editor.replaceChildren();
        setError("");
    });

    for (let month = 1; month <= 12; month++) {
        start.append(new Option(`Tháng ${month}`, month));
        end.append(new Option(`Tháng ${month}`, month));
    }

    edit.addEventListener("click", openEditor);
    el("hc-apply").addEventListener("click", applyRange);

    load();

    return { sync };
})();