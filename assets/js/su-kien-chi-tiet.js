"use strict";

let evSaving = false;
let evGeneralEvent = null;

const evCopy = value => JSON.parse(JSON.stringify(value));
const evStatuses = ["Chưa làm", "Đang làm", "Đã xong"];

function eventBlocks(d) {
    if (Array.isArray(d.blocks)) return d.blocks;

    return d.documents?.length
        ? [{
            title: "Tài liệu",
            notes: "",
            internal: false,
            attachments: d.documents
        }]
        : [];
}

function evPart(e, part) {
    const d = eventDetails(e);

    if (part === "general") {
        return {
            title: e.title,
            description: e.description || ""
        };
    }

    if (part === "time") {
        return {
            event_date: e.event_date,
            location: e.location || "",
            year: d.year ?? null,
            unknown_date: d.unknown_date ?? false,
            end: d.end || ""
        };
    }

    if (part === "program") {
        return {
            content: d.content || "",
            schedule: d.schedule || ""
        };
    }

    if (part === "tasks") {
        return {
            tasks: Array.isArray(d.tasks) ? d.tasks : []
        };
    }

    return { blocks: eventBlocks(d) };
}

async function evSavePart(e, part, value) {
    if (!eventAdmin()) {
        throw Error("Chỉ quản trị viên được chỉnh sửa.");
    }

    if (evSaving) {
        throw Error("Đang lưu, vui lòng đợi.");
    }

    evSaving = true;

    try {
        const row = await cloudFetch(
            "/rest/v1/rpc/giaoly_event_section_save",
            {
                p_id: e.id,
                p_section: part,
                p_expected: evPart(e, part),
                p_value: value
            },
            await cloudToken()
        );

        const index = state.events.findIndex(
            item => String(item.id) === String(row.id)
        );

        if (index < 0 || String(row.id) !== String(e.id)) {
            throw Error("Hãy tải lại để kiểm tra kết quả lưu.");
        }

        state.events[index] = row;
        return row;
    } finally {
        evSaving = false;
    }
}

function evInput(value = "", max = 160, type = "text") {
    const input = evNode("input");

    input.type = type;
    input.value = value ?? "";

    if (["text", "url"].includes(type)) {
        input.maxLength = max;
    }

    return input;
}

function evArea(value = "", max = 2000) {
    const input = evNode("textarea");

    input.value = value;
    input.rows = 4;
    input.maxLength = max;

    return input;
}

function evField(title, input) {
    const label = evNode("label", "", "ev2-field");
    label.append(evNode("span", title), input);
    return label;
}

function evCheck(title, checked) {
    const input = evInput("", 0, "checkbox");
    input.checked = !!checked;

    const label = evNode("label", "", "ev2-check");
    label.append(input, evNode("span", title));

    return { input, label };
}

function evEditIcon(action) {
    return evIcon(
        "Chỉnh sửa",
        "M16 3l5 5-12 12H4v-5L16 3z M14 5l5 5",
        action
    );
}

function evCardSection(root, title, edit) {
    const box = evNode("section", "", "ev2-section");
    const head = evNode("div", "", "ev2-head");

    head.append(evNode("h3", title));

    if (eventAdmin() && edit) {
        head.append(evEditIcon(() => edit(box)));
    }

    box.append(head);
    root.append(box);

    return box;
}

function evBeginEditor(box, title, build, save) {
    if (!eventAdmin()) return;

    if ($("#events-list").querySelector(".ev2-editor")) {
        notify("Hãy lưu hoặc hủy phần đang chỉnh sửa trước.");
        return;
    }

    box.replaceChildren(evNode("h3", title));

    const form = evNode("form", "", "ev2-editor");
    const fields = evNode("fieldset", "", "ev2-fields");
    const read = build(fields);

    const error = evNode("p", "", "ev2-error");
    error.setAttribute("role", "alert");

    const actions = evNode("div", "", "ev2-actions");
    const cancel = evButton("Hủy", () => renderEvents());

    const submit = evNode("button", "Lưu");
    submit.type = "submit";
    submit.className = "primary-button";

    actions.append(cancel, submit);
    form.append(fields, error, actions);
    box.append(form);

    form.onsubmit = async event => {
        event.preventDefault();

        if (
            evSaving ||
            (!form.noValidate && !form.reportValidity())
        ) {
            return;
        }

        try {
            const value = read();

            fields.disabled = true;
            cancel.disabled = true;
            submit.disabled = true;
            error.textContent = "";

            await save(value);

            renderEvents();
            notify("Đã lưu.");
        } catch (err) {
            error.textContent = err.message;
        } finally {
            fields.disabled = false;
            cancel.disabled = false;
            submit.disabled = false;
        }
    };

    form.querySelector("input,textarea,select")
        ?.focus({ preventScroll: true });
}

function renderEventDetailReadOnly(e, root) {
    const top = evNode("div", "", "ev-detail-toolbar");

    top.append(
        evButton("← Danh sách sự kiện", () => {
            selectedEvent = null;
            renderEvents();
        })
    );

    if (eventAdmin()) {
        top.append(evEditIcon(() => openEvent(e)));
    }

    root.append(
        top,
        evNode("h2", e.title.toUpperCase(), "ev-heading")
    );

    if (e.description) {
        root.append(
            evNode(
                "p",
                e.description,
                "ev-text ev2-description"
            )
        );
    }

    const d = eventDetails(e);

    const time = evCardSection(
        root,
        "THỜI GIAN – ĐỊA ĐIỂM",
        box => evEditTime(e, box)
    );

    const timeText = d.unknown_date
        ? "Chưa chốt ngày"
        : evDate(e.event_date) +
        (d.end ? " — " + evDate(d.end) : "");

    time.append(
        evNode(
            "p",
            timeText + "\n" +
            (e.location || "Chưa cập nhật địa điểm"),
            "ev-text"
        )
    );

    const program = evCardSection(
        root,
        "NỘI DUNG CHƯƠNG TRÌNH",
        box => evEditProgram(e, box)
    );

    program.append(
        evNode(
            "p",
            d.content || "Chưa cập nhật nội dung.",
            "ev-text"
        )
    );

    if (d.schedule) {
        program.append(
            evNode("h4", "Lịch trình"),
            evNode("p", d.schedule, "ev-text")
        );
    }

    const jobs = evCardSection(
        root,
        "QUẢN LÝ CÔNG VIỆC",
        box => evEditTasks(e, box)
    );

    evRenderTasks(jobs, evPart(e, "tasks").tasks);

    eventBlocks(d).forEach((block, index) => {
        if (block.internal && !eventAdmin()) return;

        const box = evCardSection(
            root,
            block.title,
            card => evEditBlock(e, index, card)
        );

        if (block.internal) {
            box.append(evNode("small", "Chỉ quản trị viên"));
        }

        if (block.notes) {
            box.append(evNode("p", block.notes, "ev-text"));
        }

        const files = evNode("div", "", "ev-attachments");

        (block.attachments || []).forEach(file => {
            if (file.internal && !eventAdmin()) return;

            const link = evLink(file.name, file.url);
            if (link) files.append(link);
        });

        if (files.children.length) {
            box.append(files);
        }

        if (eventAdmin()) {
            const actions = evNode("div", "", "ev2-actions");

            for (const [label, step] of [["↑", -1], ["↓", 1]]) {
                const button = evButton(label, async () => {
                    if (root.querySelector(".ev2-editor")) {
                        notify("Hãy lưu hoặc hủy phần đang chỉnh sửa.");
                        return;
                    }

                    const blocks = evCopy(eventBlocks(d));

                    [blocks[index], blocks[index + step]] =
                        [blocks[index + step], blocks[index]];

                    try {
                        await evSavePart(e, "blocks", { blocks });
                        renderEvents();
                    } catch (err) {
                        notify(err.message);
                    }
                });

                button.title = step < 0
                    ? "Đưa hạng mục lên"
                    : "Đưa hạng mục xuống";

                button.disabled =
                    index + step < 0 ||
                    index + step >= eventBlocks(d).length;

                actions.append(button);
            }

            box.append(actions);
        }
    });

    if (eventAdmin()) {
        const add = evButton("＋ Thêm hạng mục", () => {
            if (root.querySelector(".ev2-editor")) {
                notify("Hãy lưu hoặc hủy phần đang chỉnh sửa.");
                return;
            }

            if (eventBlocks(d).length >= 30) {
                notify("Tối đa 30 hạng mục.");
                return;
            }

            const box = evCardSection(root, "HẠNG MỤC MỚI");

            root.insertBefore(box, add);
            evEditBlock(e, null, box);
            box.scrollIntoView({ block: "nearest" });
        });

        add.className = "secondary-button";
        root.append(add);
    }
}

function evEditTime(e, box) {
    evBeginEditor(
        box,
        "THỜI GIAN – ĐỊA ĐIỂM",
        fields => {
            const d = eventDetails(e);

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
                d.unknown_date ? "" : evLocal(e.event_date),
                0,
                "datetime-local"
            );

            const end = evInput(
                d.end ? evLocal(d.end) : "",
                0,
                "datetime-local"
            );

            const locationInput = evInput(e.location, 160);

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
                evField("Địa điểm", locationInput),
                evField("Bắt đầu · giờ Nhật Bản", start),
                evField("Kết thúc · không bắt buộc", end)
            );

            fields.append(unknown.label, grid);

            return () => {
                if (
                    !unknown.input.checked &&
                    end.value &&
                    end.value < start.value
                ) {
                    throw Error("Giờ kết thúc phải sau giờ bắt đầu.");
                }

                if (
                    !unknown.input.checked &&
                    Number(start.value.slice(0, 4)) !== Number(year.value)
                ) {
                    throw Error("Năm phải trùng với ngày bắt đầu.");
                }

                return {
                    year: Number(year.value),
                    unknown_date: unknown.input.checked,
                    event_date: unknown.input.checked ? "" : start.value,
                    end: unknown.input.checked ? "" : end.value,
                    location: locationInput.value.trim()
                };
            };
        },
        value => evSavePart(e, "time", value)
    );
}

function evEditProgram(e, box) {
    evBeginEditor(
        box,
        "NỘI DUNG CHƯƠNG TRÌNH",
        fields => {
            const d = eventDetails(e);
            const content = evArea(d.content || "", 20000);
            const schedule = evArea(d.schedule || "", 20000);

            content.rows = 8;

            fields.append(
                evField("Nội dung chương trình", content)
            );

            if (d.schedule) {
                fields.append(
                    evField("Lịch trình đã có", schedule)
                );
            }

            return () => ({
                content: content.value.trim(),
                schedule: schedule.value.trim()
            });
        },
        value => evSavePart(e, "program", value)
    );
}

function evRenderTasks(box, tasks) {
    const wrap = evNode("div", "", "ev2-table-wrap");

    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", "Bảng công việc");

    const table = evNode("table", "", "ev2-table");
    const head = evNode("thead");
    const header = evNode("tr");

    const labels = [
        "STT",
        "Công việc",
        "Trạng thái",
        "Người phụ trách",
        "Ghi chú"
    ];

    labels.forEach(label => {
        const th = evNode("th", label);
        th.scope = "col";
        header.append(th);
    });

    head.append(header);
    table.append(head);

    const body = evNode("tbody");

    tasks.forEach((task, i) => {
        const row = evNode("tr");

        [
            String(i + 1),
            task.name,
            task.status,
            task.assignee,
            task.notes
        ].forEach((value, j) => {
            const cell = evNode("td", value || "—");
            cell.dataset.label = labels[j];
            row.append(cell);
        });

        body.append(row);
    });

    table.append(body);
    wrap.append(table);
    box.append(wrap);

    if (!tasks.length) {
        box.append(evNode("p", "Chưa có công việc."));
    }
}

function evOrderButtons(row) {
    const controls = evNode("div", "", "ev2-actions");

    controls.append(
        evButton("↑", () => {
            if (row.previousElementSibling) {
                row.before(row.previousElementSibling);
            }
        }),
        evButton("↓", () => {
            if (row.nextElementSibling) {
                row.after(row.nextElementSibling);
            }
        }),
        evButton("×", () => row.remove())
    );

    controls.children[0].setAttribute(
        "aria-label",
        "Di chuyển lên"
    );

    controls.children[1].setAttribute(
        "aria-label",
        "Di chuyển xuống"
    );

    controls.children[2].setAttribute(
        "aria-label",
        "Bỏ dòng khỏi bản chỉnh sửa"
    );

    return controls;
}

function evEditTasks(e, box) {
    evBeginEditor(
        box,
        "QUẢN LÝ CÔNG VIỆC",
        fields => {
            const list = evNode("div", "", "ev2-rows");

            const addRow = (task = {}) => {
                if (list.children.length >= 200) {
                    notify("Tối đa 200 công việc.");
                    return;
                }

                const row = evNode("div", "", "ev2-row");
                const grid = evNode("div", "", "ev2-grid");

                const name = evInput(task.name, 500);
                name.required = true;

                const status = evNode("select");

                evStatuses.forEach(value => {
                    const option = evNode("option", value);
                    option.value = value;
                    status.append(option);
                });

                status.value = evStatuses.includes(task.status)
                    ? task.status
                    : evStatuses[0];

                const assignee = evInput(task.assignee, 180);
                const notes = evArea(task.notes || "", 2000);

                assignee.placeholder = "Nhập tên người phụ trách";

                grid.append(
                    evField("Công việc", name),
                    evField("Trạng thái", status),
                    evField("Người phụ trách", assignee),
                    evField("Ghi chú", notes)
                );

                row.append(evOrderButtons(row), grid);

                row.read = () => ({
                    name: name.value.trim(),
                    status: status.value,
                    assignee: assignee.value.trim(),
                    notes: notes.value.trim()
                });

                list.append(row);
            };

            evPart(e, "tasks").tasks.forEach(addRow);

            fields.append(
                list,
                evButton("＋ Thêm công việc", () => addRow())
            );

            return () => ({
                tasks: Array.from(
                    list.children,
                    row => row.read()
                )
            });
        },
        value => evSavePart(e, "tasks", value)
    );
}

function evEditBlock(e, index, box) {
    const blocks = evCopy(eventBlocks(eventDetails(e)));
    const block = index === null ? {} : blocks[index];

    let remove = false;

    evBeginEditor(
        box,
        index === null ? "THÊM HẠNG MỤC" : "SỬA HẠNG MỤC",
        fields => {
            const title = evInput(block.title, 120);
            title.required = true;

            const notes = evArea(block.notes || "", 10000);

            const internal = evCheck(
                "Hạng mục chỉ dành cho quản trị viên",
                block.internal
            );

            fields.append(
                evField("Tên hạng mục", title),
                evField("Nội dung", notes),
                internal.label
            );

            const files = evNode("div", "", "ev2-rows");

            const addFile = (file = {}) => {
                if (files.children.length >= 50) {
                    notify("Tối đa 50 tệp mỗi hạng mục.");
                    return;
                }

                const row = evNode("div", "", "ev2-row");
                const name = evInput(file.name, 120);
                const url = evInput(file.url, 2000, "url");

                name.required = true;
                url.required = true;
                url.pattern = "https://.*";
                url.placeholder = "https://...";

                const secret = evCheck(
                    "Tệp chỉ dành cho quản trị viên",
                    file.internal
                );

                row.append(
                    evOrderButtons(row),
                    evField("Tên tệp", name),
                    evField("Liên kết HTTPS", url),
                    secret.label
                );

                row.read = () => ({
                    ...file,
                    name: name.value.trim(),
                    url: url.value.trim(),
                    internal: secret.input.checked
                });

                files.append(row);
            };

            (block.attachments || []).forEach(addFile);

            fields.append(
                files,
                evButton(
                    "＋ Thêm liên kết tài liệu",
                    () => addFile()
                )
            );

            if (index !== null) {
                fields.append(
                    evButton("Xóa hạng mục", () => {
                        if (!confirm(
                            "Xóa hạng mục này? Liên kết tài liệu gốc vẫn được giữ."
                        )) {
                            return;
                        }

                        remove = true;

                        const form = fields.closest("form");
                        form.noValidate = true;

                        fields.querySelectorAll("[required]").forEach(
                            input => input.required = false
                        );

                        form.requestSubmit();
                    })
                );
            }

            return () => {
                const next = evCopy(blocks);

                if (remove) {
                    next.splice(index, 1);
                } else {
                    const value = {
                        ...block,
                        title: title.value.trim(),
                        notes: notes.value.trim(),
                        internal: internal.input.checked,
                        attachments: Array.from(
                            files.children,
                            row => row.read()
                        )
                    };

                    if (index === null) {
                        next.push(value);
                    } else {
                        next[index] = value;
                    }
                }

                return { blocks: next };
            };
        },
        value => evSavePart(e, "blocks", value)
    );
}

function openEvent(e = null) {
    if (!eventAdmin() || evSaving) return;

    evGeneralEvent = e ? evCopy(e) : null;

    $("#event-form").reset();
    $("#event-error").textContent = "";
    $("#event-error").hidden = true;

    $("#event-title").textContent = e
        ? "SỬA SỰ KIỆN"
        : "THÊM SỰ KIỆN";

    $("#event-name").value = e?.title || "";
    $("#event-description").value = e?.description || "";

    $("#event-publish").textContent = e
        ? "Lưu thay đổi"
        : "Tạo sự kiện";

    $("#event-dialog").showModal();
}

$("#add-event").onclick = () => openEvent();

$("#event-form").onsubmit = async event => {
    event.preventDefault();

    if (!eventAdmin() || evSaving) return;

    const form = event.currentTarget;
    const e = evGeneralEvent;

    const value = {
        title: $("#event-name").value.trim(),
        description: $("#event-description").value.trim()
    };

    const controls = Array.from(
        form.querySelectorAll("input,textarea,button")
    );

    controls.forEach(control => control.disabled = true);

    try {
        if (e) {
            await evSavePart(e, "general", value);
        } else {
            evSaving = true;

            const year = Number(
                new Intl.DateTimeFormat("en", {
                    year: "numeric",
                    timeZone: "Asia/Tokyo"
                }).format(new Date())
            );

            await request("/api/events", "POST", {
                ...value,
                event_date: "",
                location: "",
                details: {
                    year,
                    unknown_date: true,
                    end: "",
                    content: "",
                    schedule: "",
                    tasks: [],
                    blocks: [],
                    visibility: "published"
                }
            });
        }

        $("#event-dialog").close();

        if (e) {
            renderEvents();
        } else {
            try {
                await refresh();
            } catch {
                notify("Đã tạo sự kiện. Hãy làm mới trang để tải danh sách.");
                return;
            }
        }

        notify("Đã lưu sự kiện.");
    } catch (err) {
        $("#event-error").hidden = false;
        $("#event-error").textContent = err.message;
    } finally {
        evSaving = false;
        controls.forEach(control => control.disabled = false);
    }
};

$("#event-dialog").addEventListener("cancel", event => {
    if (evSaving) event.preventDefault();
});

async function deleteEvent(e) {
    if (!eventAdmin() || evSaving) return;

    if (!confirm(
        `Xóa vĩnh viễn sự kiện “${e.title}”? Tài liệu Drive vẫn được giữ.`
    )) {
        return;
    }

    evSaving = true;

    try {
        await request("/api/events/" + e.id, "DELETE", {});

        selectedEvent = null;
        await refresh();
        notify("Đã xóa sự kiện.");
    } catch (err) {
        notify(err.message);
    } finally {
        evSaving = false;
    }
}