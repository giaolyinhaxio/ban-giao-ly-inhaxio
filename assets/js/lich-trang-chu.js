"use strict";

const HomeCalendar = (() => {
    const el = id => document.getElementById(id);
    const container = el("hc-table");
    const status = el("hc-status");
    const edit = el("hc-edit");
    const dialog = el("hc-dialog");
    const form = el("hc-form");
    const editor = el("hc-editor");
    const error = el("hc-error");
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
    const iso = date => date.toISOString().slice(0, 10);
    const dateLabel = value => value.split("-").reverse().join("/");

    function node(tag, text = "", className = "") {
        const item = document.createElement(tag);
        item.textContent = text;
        item.className = className;
        return item;
    }

    function setError(message) {
        error.textContent = message;
        error.hidden = !message;

        if (message && dialog.open) {
            error.scrollIntoView({ block: "nearest" });
        }
    }

    function parseDate(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            throw Error("Vui lòng chọn đầy đủ ngày bắt đầu và kết thúc.");
        }

        const date = new Date(`${value}T00:00:00Z`);

        if (!Number.isFinite(date.getTime()) || iso(date) !== value) {
            throw Error("Ngày không hợp lệ.");
        }

        return date;
    }

    function maximumEnd(value) {
        const date = parseDate(value);
        const y = date.getUTCFullYear() + 3;
        const m = date.getUTCMonth();
        const day = Math.min(
            date.getUTCDate(),
            new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
        );

        return iso(new Date(Date.UTC(y, m, day - 1)));
    }

    function readRange() {
        const first = start.value;
        const last = end.value;

        parseDate(first);
        parseDate(last);

        if (first < "2000-01-01" || last > "2200-12-31") {
            throw Error("Chọn ngày trong khoảng năm 2000–2200.");
        }

        if (last < first) {
            throw Error("Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.");
        }

        const maximum = maximumEnd(first);

        if (last > maximum) {
            throw Error(
                `Chỉ được hiển thị tối đa 3 năm. Ngày kết thúc muộn nhất là ${dateLabel(maximum)}.`
            );
        }

        return { first, last };
    }

    function sundays(first, last) {
        const date = parseDate(first);
        const finish = parseDate(last);
        const result = [];

        date.setUTCDate(
            date.getUTCDate() + (7 - date.getUTCDay()) % 7
        );

        while (date <= finish) {
            result.push(iso(date));
            date.setUTCDate(date.getUTCDate() + 7);
        }

        return result;
    }

    function monthSundays(y, m) {
        return sundays(
            `${y}-${pad(m)}-01`,
            iso(new Date(Date.UTC(y, m, 0)))
        );
    }

    // Đọc được cả dữ liệu lịch một năm đã lưu trước đây.
    function normalizeData(data) {
        const result = copy(data);

        if (!result.start_date) {
            result.start_date =
                `${result.year}-${pad(result.start_month)}-01`;

            result.end_date = iso(
                new Date(Date.UTC(result.year, result.end_month, 0))
            );
        }

        return {
            start_date: result.start_date,
            end_date: result.end_date,
            merge_rest: result.merge_rest === true,
            days: result.days.slice().sort(
                (a, b) => a.date.localeCompare(b.date)
            )
        };
    }

    function sync(path) {
        edit.hidden = !admin();
        edit.disabled = busy || !saved;

        if (dialog.open && (!admin() || path !== "trang-chu")) {
            dialog.close();
        }
    }

    function createYear(y) {
        const section = node("section", "", "home-calendar-year");
        const heading = node("h3", `NĂM ${y}`, "hc-year-title");
        heading.id = `hc-year-${y}`;
        section.setAttribute("aria-labelledby", heading.id);

        const table = node("table", "", "home-calendar-table");
        table.append(node(
            "caption",
            `Lịch học Giáo lý năm ${y}`,
            "home-calendar-sr"
        ));

        const header = table.createTHead().insertRow();

        for (const label of [
            "Tháng", "Tuần 1", "Tuần 2", "Tuần 3", "Tuần 4", "Tuần 5"
        ]) {
            const th = node("th", label);
            th.scope = "col";
            header.append(th);
        }

        const tbody = table.createTBody();
        section.append(heading, table);
        container.append(section);

        return tbody;
    }

    function drawMonth(tbody, y, m, data, byDate) {
        const dates = monthSundays(y, m);
        const tr = document.createElement("tr");
        const heading = node("th", `Tháng ${m}`);
        heading.scope = "row";
        tr.append(heading);

        for (let index = 0; index < 5;) {
            const current = byDate.get(dates[index]);

            // Giữ đúng cột tuần, kể cả khi bắt đầu giữa tháng.
            if (!current) {
                tr.append(node("td", "", "home-calendar-empty"));
                index++;
                continue;
            }

            let span = 1;

            if (data.merge_rest && current.kind === "rest") {
                while (index + span < dates.length) {
                    const next = byDate.get(dates[index + span]);

                    if (
                        !next ||
                        next.kind !== "rest" ||
                        next.note.trim() !== current.note.trim()
                    ) break;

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
                        `Từ ${dateLabel(current.date)} đến ${dateLabel(dates[index + span - 1])}`,
                        "home-calendar-sr"
                    )
                );
            } else {
                cell.append(node("strong", Number(current.date.slice(8))));

                if (current.note) cell.append(node("span", current.note));

                if (current.kind === "rest" && !/nghỉ/i.test(current.note)) {
                    cell.append(node("span", "Nghỉ học", "hc-rest-label"));
                }
            }

            tr.append(cell);
            index += span;
        }

        tbody.append(tr);
    }

    function draw() {
        if (!saved) return;

        const data = saved.data;
        const first = parseDate(data.start_date);
        const last = parseDate(data.end_date);
        const cursor = new Date(Date.UTC(
            first.getUTCFullYear(), first.getUTCMonth(), 1
        ));
        const byDate = new Map(data.days.map(day => [day.date, day]));

        container.replaceChildren();

        let previousYear = null;
        let tbody = null;

        while (cursor <= last) {
            const y = cursor.getUTCFullYear();
            const m = cursor.getUTCMonth() + 1;

            if (y !== previousYear) {
                tbody = createYear(y);
                previousYear = y;
            }

            drawMonth(tbody, y, m, data, byDate);
            cursor.setUTCMonth(cursor.getUTCMonth() + 1);
        }

        container.hidden = false;
        status.textContent = data.days.length
            ? ""
            : "Khoảng thời gian đã chọn không có ngày Chúa nhật.";
        status.hidden = !status.textContent;
    }

    async function load() {
        try {
            const incoming = await cloudFetch(
                "/rest/v1/rpc/giaoly_home_calendar_get", {}, null
            );

            if (!incoming?.data || !Array.isArray(incoming.data.days)) {
                throw Error("Chưa có dữ liệu lịch.");
            }

            saved = {
                data: normalizeData(incoming.data),
                revision: incoming.revision
            };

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

        if (!draft.days.length) {
            editor.append(node(
                "p",
                "Khoảng đã chọn không có ngày Chúa nhật.",
                "hc-help"
            ));
        }

        for (const day of draft.days) {
            const monthKey = day.date.slice(0, 7);

            if (monthKey !== previousMonth) {
                editor.append(node(
                    "h3",
                    `Tháng ${Number(day.date.slice(5, 7))}/${day.date.slice(0, 4)}`
                ));
                previousMonth = monthKey;
            }

            const row = node("div", "", "hc-edit-day");
            const label = dateLabel(day.date);
            const date = node("strong", `CN ${label}`);
            const type = document.createElement("select");

            for (const [value, text] of kinds) {
                type.append(new Option(text, value));
            }

            type.value = day.kind;
            type.setAttribute("aria-label", `Loại lịch ngày ${label}`);
            type.addEventListener("change", () => {
                day.kind = type.value;
            });

            const note = document.createElement("textarea");
            note.rows = 2;
            note.maxLength = 500;
            note.value = day.note;
            note.placeholder = "Ghi chú, ví dụ: Nghỉ hè";
            note.setAttribute("aria-label", `Ghi chú ngày ${label}`);
            note.addEventListener("input", () => {
                day.note = note.value;
            });

            row.append(date, type, note);
            editor.append(row);
        }
    }

    function applyRange() {
        if (!draft || busy) return;
        setError("");

        try {
            const { first, last } = readRange();
            const dates = sundays(first, last);
            const retained = new Set(dates);
            const removed = draft.days.some(
                day => !retained.has(day.date)
                    && (day.kind !== "normal" || day.note.trim())
            );

            if (
                removed &&
                !window.confirm(
                    "Khoảng mới sẽ bỏ một số ngày đã có nội dung khỏi lịch nếu lưu. Tiếp tục cập nhật khung?"
                )
            ) return;

            const existing = new Map(draft.days.map(day => [day.date, day]));

            draft.start_date = first;
            draft.end_date = last;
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
        start.value = draft.start_date;
        end.value = draft.end_date;
        merge.checked = draft.merge_rest;
        setError("");
        drawEditor();
        dialog.showModal();
        dialog.querySelector(".hc-dialog-body").scrollTop = 0;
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
            const { first, last } = readRange();

            if (
                first !== draft.start_date ||
                last !== draft.end_date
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

            saved = {
                data: normalizeData(result.data),
                revision: result.revision
            };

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

    edit.addEventListener("click", openEditor);
    el("hc-apply").addEventListener("click", applyRange);

    load();

    return { sync };
})();