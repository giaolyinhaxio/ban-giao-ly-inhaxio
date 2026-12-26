"use strict";

const evStatusClass = value =>
    value === "Đã xong"
        ? "ev3-done"
        : value === "Đang làm"
            ? "ev3-doing"
            : "ev3-todo";

let evDetailDirty = () => false;

window.addEventListener("beforeunload", event => {
    if (evDetailDirty()) {
        event.preventDefault();
        event.returnValue = "";
    }
});

function renderEventDetail(e, root) {
    evDetailDirty = () => false;

    // Người xem chỉ đọc nội dung.
    if (!eventAdmin()) {
        renderEventDetailReadOnly(e, root);

        root.querySelectorAll(".ev2-table tbody tr").forEach(row => {
            const cell = row.children[2];

            const badge = evNode(
                "span",
                cell.textContent,
                "ev3-status " + evStatusClass(cell.textContent)
            );

            cell.replaceChildren(badge);
        });

        return;
    }

    const form = evNode("form", "", "ev3-form");
    const fields = evNode("fieldset", "", "ev2-fields");
    const changes = [];

    const track = (part, read) => {
        changes.push({
            part,
            read,
            initial: JSON.stringify(read())
        });
    };

    const dirty = () =>
        changes.some(item =>
            JSON.stringify(item.read()) !== item.initial
        );

    evDetailDirty = () => form.isConnected && dirty();

    const back = evButton("← Danh sách sự kiện", () => {
        if (evSaving) return;

        if (
            dirty() &&
            !confirm("Rời trang và bỏ các thay đổi chưa lưu?")
        ) {
            return;
        }

        selectedEvent = null;
        renderEvents();
    });

    back.className = "secondary-button";

    root.append(
        back,
        evNode("h2", e.title.toUpperCase(), "ev-heading"),
        form
    );

    form.append(fields);

    // Thông tin chung.
    const general = evNode("div", "", "ev3-general");
    const title = evInput(e.title, 120);
    const description = evArea(e.description || "", 2000);

    title.required = true;
    title.minLength = 2;

    general.append(
        evField("Tên sự kiện", title),
        evField("Giới thiệu ngắn", description)
    );

    fields.append(general);

    track("general", () => ({
        title: title.value.trim(),
        description: description.value.trim()
    }));

    // Thời gian – Địa điểm.
    const d = eventDetails(e);

    const time = evCardSection(
        fields,
        "THỜI GIAN – ĐỊA ĐIỂM"
    );

    const unknown = evCheck(
        "Chưa chốt ngày",
        d.unknown_date
    );

    const year = evInput(
        d.year || evYear(e),
        0,
        "number"
    );

    year.min = 2000;
    year.max = 2200;
    year.required = true;

    const start = evInput(
        d.unknown_date ? "" : evLocal(e.event_date).slice(0, 10),
        0,
        "date"
    );

    const end = evInput(
        d.end ? evLocal(d.end).slice(0, 10) : "",
        0,
        "date"
    );

    const place = evInput(e.location, 160);

    const toggle = () => {
        start.disabled = unknown.input.checked;
        end.disabled = unknown.input.checked;
        start.required = !unknown.input.checked;
    };

    unknown.input.onchange = toggle;
    toggle();

    const grid = evNode("div", "", "ev2-grid");

    grid.append(
        evField("Năm", year),
        evField("Địa điểm", place),
        evField("Ngày bắt đầu", start),
        evField("Ngày kết thúc · không bắt buộc", end)
    );

    time.append(unknown.label, grid);

    track("time", () => ({
        year: Number(year.value),
        unknown_date: unknown.input.checked,
        event_date:
            unknown.input.checked || !start.value
                ? ""
                : start.value + "T00:00",
        end:
            unknown.input.checked || !end.value
                ? ""
                : end.value + "T23:59",
        location: place.value.trim()
    }));

    // Nội dung chương trình.
    const program = evCardSection(
        fields,
        "NỘI DUNG CHƯƠNG TRÌNH"
    );

    const content = evArea(d.content || "", 20000);
    const schedule = evArea(d.schedule || "", 20000);

    content.rows = 6;

    program.append(
        evField("Nội dung chương trình", content)
    );

    if (d.schedule) {
        program.append(
            evField("Lịch trình đã có", schedule)
        );
    }

    track("program", () => ({
        content: content.value.trim(),
        schedule: schedule.value.trim()
    }));

    // Bảng công việc.
    const jobs = evCardSection(
        fields,
        "QUẢN LÝ CÔNG VIỆC"
    );

    const wrap = evNode(
        "div",
        "",
        "ev2-table-wrap ev3-task-wrap"
    );

    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", "Bảng công việc");

    const table = evNode(
        "table",
        "",
        "ev2-table ev3-task-table"
    );

    const head = evNode("thead");
    const header = evNode("tr");

    const labels = [
        "STT",
        "Công việc",
        "Trạng thái",
        "Người phụ trách",
        "Ghi chú",
        ""
    ];

    labels.forEach((text, index) => {
        const th = evNode("th", text);
        th.scope = "col";

        if (index === 5) {
            th.setAttribute("aria-label", "Xóa dòng");
        }

        header.append(th);
    });

    head.append(header);

    const body = evNode("tbody");
    const foot = evNode("tfoot");

    const renumber = () => {
        Array.from(body.children).forEach((row, index) => {
            row.children[0].textContent = String(index + 1);
        });
    };

    const addTask = (task = {}) => {
        if (body.children.length >= 200) {
            notify("Tối đa 200 công việc.");
            return;
        }

        const row = evNode("tr");

        const name = evArea(task.name || "", 500);
        name.rows = 2;
        name.required = true;

        const status = evNode("select");

        evStatuses.forEach(value => {
            const option = evNode("option", value);
            option.value = value;
            status.append(option);
        });

        status.value = evStatuses.includes(task.status)
            ? task.status
            : "Chưa làm";

        const color = () => {
            status.className =
                "ev3-status " + evStatusClass(status.value);
        };

        status.onchange = color;
        color();

        const assignee = evInput(task.assignee, 180);
        const notes = evArea(task.notes || "", 2000);
        notes.rows = 2;

        const remove = evButton("×", () => {
            row.remove();
            renumber();
        });

        remove.setAttribute(
            "aria-label",
            "Xóa công việc khỏi bản chỉnh sửa"
        );

        [
            null,
            name,
            status,
            assignee,
            notes,
            remove
        ].forEach((control, index) => {
            const cell = evNode("td");
            cell.dataset.label = labels[index];

            if (control) {
                cell.append(control);

                if (index < 5) {
                    control.setAttribute(
                        "aria-label",
                        labels[index]
                    );
                }
            }

            row.append(cell);
        });

        row.read = () => ({
            name: name.value.trim(),
            status: status.value,
            assignee: assignee.value.trim(),
            notes: notes.value.trim()
        });

        body.append(row);
        renumber();

        return name;
    };

    evPart(e, "tasks").tasks.forEach(addTask);

    const addRow = evNode("tr");
    const addCell = evNode("td");
    addCell.colSpan = 6;

    addCell.append(
        evButton(
            "+ Thêm",
            () => addTask()?.focus()
        )
    );

    addRow.append(addCell);
    foot.append(addRow);

    table.append(head, body, foot);
    wrap.append(table);
    jobs.append(wrap);

    track("tasks", () => ({
        tasks: Array.from(
            body.children,
            row => row.read()
        )
    }));

    // Các hạng mục.
    const blockList = evNode("div");
    fields.append(blockList);

    const addBlock = (block = {}) => {
        if (blockList.children.length >= 30) {
            notify("Tối đa 30 hạng mục.");
            return;
        }

        const box = evCardSection(
            blockList,
            "HẠNG MỤC"
        );

        const name = evInput(block.title, 120);
        name.required = true;

        const notes = evArea(block.notes || "", 10000);

        const internal = evCheck(
            "Chỉ quản trị viên xem hạng mục này",
            block.internal
        );

        box.append(
            evOrderButtons(box),
            evField("Tên hạng mục", name),
            evField("Nội dung", notes),
            internal.label
        );

        const files = evNode("div");

        const addFile = (file = {}) => {
            if (files.children.length >= 50) {
                notify("Tối đa 50 tệp mỗi hạng mục.");
                return;
            }

            const row = evNode("div", "", "ev2-row");
            const fileName = evInput(file.name, 120);
            const url = evInput(file.url, 2000, "url");

            fileName.required = true;
            url.required = true;
            url.pattern = "https://.*";

            const secret = evCheck(
                "Tệp chỉ dành cho quản trị viên",
                file.internal
            );

            row.append(
                evOrderButtons(row),
                evField("Tên tệp", fileName),
                evField("Liên kết HTTPS", url),
                secret.label
            );

            row.read = () => ({
                ...file,
                name: fileName.value.trim(),
                url: url.value.trim(),
                internal: secret.input.checked
            });

            files.append(row);
        };

        (block.attachments || []).forEach(addFile);

        box.append(
            files,
            evButton(
                "＋ Thêm liên kết tài liệu",
                () => addFile()
            )
        );

        box.read = () => ({
            ...block,
            title: name.value.trim(),
            notes: notes.value.trim(),
            internal: internal.input.checked,
            attachments: Array.from(
                files.children,
                row => row.read()
            )
        });

        return name;
    };

    eventBlocks(d).forEach(addBlock);

    fields.append(
        evButton(
            "＋ Thêm hạng mục",
            () => addBlock()?.focus()
        )
    );

    track("blocks", () => ({
        blocks: Array.from(
            blockList.children,
            box => box.read()
        )
    }));

    // Thanh lưu chung.
    const bar = evNode("div", "", "ev3-savebar");

    const message = evNode(
        "p",
        "Chỉnh sửa xong, bấm Lưu thay đổi."
    );

    message.setAttribute("role", "status");

    const cancel = evButton("Hủy thay đổi", () => {
        if (
            !dirty() ||
            confirm("Bỏ tất cả thay đổi chưa lưu?")
        ) {
            renderEvents();
        }
    });

    const save = evNode(
        "button",
        "Lưu thay đổi",
        "primary-button"
    );

    save.type = "submit";

    bar.append(message, cancel, save);
    form.append(bar);

    form.onsubmit = async event => {
        event.preventDefault();

        if (
            !eventAdmin() ||
            evSaving ||
            !form.reportValidity()
        ) {
            return;
        }

        if (!unknown.input.checked) {
            if (
                Number(start.value.slice(0, 4)) !==
                Number(year.value)
            ) {
                message.textContent =
                    "Năm phải trùng với ngày bắt đầu.";
                return;
            }

            if (end.value && end.value < start.value) {
                message.textContent =
                    "Ngày kết thúc không được trước ngày bắt đầu.";
                return;
            }
        }

        const pending = changes
            .filter(item =>
                JSON.stringify(item.read()) !== item.initial
            )
            .map(item => ({
                section: item.part,
                expected: evPart(e, item.part),
                value: item.read()
            }));

        if (!pending.length) {
            message.textContent = "Chưa có thay đổi cần lưu.";
            return;
        }

        evSaving = true;
        fields.disabled = true;
        cancel.disabled = true;
        save.disabled = true;
        back.disabled = true;

        message.textContent = "Đang lưu…";

        try {
            const row = await cloudFetch(
                "/rest/v1/rpc/giaoly_event_sections_save",
                {
                    p_id: e.id,
                    p_changes: pending
                },
                await cloudToken()
            );

            const index = state.events.findIndex(
                item => String(item.id) === String(e.id)
            );

            if (
                index < 0 ||
                String(row.id) !== String(e.id)
            ) {
                throw Error(
                    "Hãy làm mới để kiểm tra kết quả lưu."
                );
            }

            state.events[index] = row;
            evDetailDirty = () => false;

            renderEvents();
            notify("Đã lưu thay đổi.");
        } catch (err) {
            message.textContent = err.message;
        } finally {
            evSaving = false;
            fields.disabled = false;
            cancel.disabled = false;
            save.disabled = false;
            back.disabled = false;
        }
    };
}