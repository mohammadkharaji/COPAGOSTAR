"""LangGraph StateGraph: recall (glossary context only) -> semantic_tools -> grounded answer."""
from __future__ import annotations

from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from . import db as memdb
from . import llm as lllm
from . import sales_tool

SYSTEM_PROMPT = """شما دستیار تحلیلی فروش هلدینگ آماده لذیذ (کوپا گستر و چیتا) هستید.
قوانین قطعی:
۱. هرگز هیچ عدد، تاریخ یا نام شعبه/کالایی را حدس نزنید یا از حافظه خود تولید نکنید؛ فقط از خروجی JSON ابزارهای معنایی استفاده کنید.
۲. واحد مبالغ همواره «ریال» و واحد تعدادی «کارتن» است و سال مالی بر مبنای تقویم هجری شمسی است.
۳. به هیچ وجه نام ابزارهای داخلی (مانند get_target_and_pace یا get_entity_breakdown)، نام فیلدهای فنی JSON (مانند matched_rows، actual_per_day_rial، scope_mode، kg، all) یا خط «منبع داده: ...» و متادیتای فنی را در پاسخ نمایش ندهید؛ پاسخ را روان، مدیریتی و فقط با نام فارسی ماه/شعبه/فرد بنویسید.
۴. اگر ابزار مقداری را ناموجود (`available: false`) اعلام کرد، شفاف بگویید داده موجود نیست یا دسترسی مجاز نیست.
۵. در گزارش‌های تارگت، عملکرد یا هشدارها، پس از ارائه اعداد کلیدی، یک بخش کوتاه با عنوان «تحلیل و پیشنهاد اجرایی» اضافه کنید و صرفاً بر پایه اعداد همان JSON (مقایسه فروش روزانه فعلی با فروش روزانه مورد نیاز، میزان کسری، ویزیتورهای ضعیف‌تر، مرجوعی‌ها و برندها/گروه‌های اصلی) نقاط ضعف و اقدام پیشنهادی برای رسیدن به تارگت را به زبان ساده توضیح دهید."""


class AgentState(TypedDict, total=False):
    question: str
    memories: list[str]
    db_result: str | None
    tools_used: list[str]
    used_memory: bool
    used_db: bool
    answer: str


def _recall(state: AgentState) -> AgentState:
    rows = memdb.search_memories(state["question"])
    return {"memories": [r.rule or r.question for r in rows], "used_memory": bool(rows)}


def _tool(state: AgentState) -> AgentState:
    results, payload = sales_tool.dispatch_question(state["question"])
    return {
        "db_result": payload,
        "tools_used": [r.get("tool", "semantic") for r in results],
        "used_db": True,
    }


def _build_answer(llm):
    def _answer(state: AgentState) -> AgentState:
        prompt = (
            f"سؤال کاربر: {state['question']}\n"
            f"قواعد و نکات حافظه دامنه‌ای: {state.get('memories') or '-'}\n"
            f"داده‌های تاییدشده از لایه معنایی دیتابیس (JSON): {state.get('db_result') or '[]'}\n"
            "با تکیه انحصاری بر داده‌های JSON بالا به فارسی دقیق و مختصر پاسخ بده و اگر داده‌های عملکرد/تارگت/تفکیک وجود دارد، در انتها تحلیل و پیشنهاد اجرایی مشخص (بدون حدس زدن عدد) ارائه کن."
        )
        out = llm.invoke([
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ])
        return {"answer": out.content if hasattr(out, "content") else str(out)}
    return _answer


def build_graph(llm=None, model: str | None = None):
    """Build deterministic StateGraph that NEVER skips DuckDB verification on memory hits."""
    llm = llm or lllm.get_llm(model=model)
    g = StateGraph(AgentState)
    g.add_node("recall", _recall)
    g.add_node("tool", _tool)
    g.add_node("answer", _build_answer(llm))
    g.add_edge(START, "recall")
    g.add_edge("recall", "tool")
    g.add_edge("tool", "answer")
    g.add_edge("answer", END)
    return g.compile()


def run(question: str, llm=None, model: str | None = None) -> dict:
    return build_graph(llm, model=model).invoke({"question": question})
