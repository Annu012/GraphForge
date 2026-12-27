export const LANGGRAPH_PYTHON_BLUEPRINT = `"""
Reference Python 3.11+ LangGraph implementation mirroring GraphForge's workflow.
Uses Groq LLM (openai/gpt-oss-120b) or any LangChain-compatible chat model.
"""
from typing import TypedDict, List, Literal
from langgraph.graph import StateGraph, END
from pydantic import BaseModel

class ImplementationTask(BaseModel):
    id: int
    title: str
    target_files: List[str]
    instructions: str

class AgentState(TypedDict):
    user_prompt: str
    plan: dict
    tasks: List[ImplementationTask]
    current_task_index: int
    workspace_files: dict[str, str]
    trace: List[str]

# Custom workspace tools exposed to the Coder Agent:
# - list_files() -> list[str]
# - read_file(path: str) -> str
# - write_file(path: str, content: str) -> str
# - delete_file(path: str) -> str

def planner_node(state: AgentState) -> dict:
    """Understands user prompt and outputs a structured development plan."""
    # llm.with_structured_output(DevelopmentPlan).invoke(state["user_prompt"])
    return {"plan": {"app_name": "Generated App"}, "trace": state["trace"] + ["planner:done"]}

def architect_node(state: AgentState) -> dict:
    """Converts the development plan into sequential, file-level tasks."""
    # llm.with_structured_output(ArchitectureSpec).invoke(state["plan"])
    return {"tasks": [], "current_task_index": 0, "trace": state["trace"] + ["architect:done"]}

def coder_node(state: AgentState) -> dict:
    """Executes one task iteratively using list_files, read_file, write_file tools."""
    idx = state["current_task_index"]
    # tool_agent.invoke({"task": state["tasks"][idx]})
    return {"current_task_index": idx + 1, "trace": state["trace"] + [f"coder:task_{idx + 1}"]}

def has_remaining_tasks(state: AgentState) -> Literal["coder", "end"]:
    if state["current_task_index"] < len(state["tasks"]):
        return "coder"
    return "end"

workflow = StateGraph(AgentState)
workflow.add_node("planner", planner_node)
workflow.add_node("architect", architect_node)
workflow.add_node("coder", coder_node)

workflow.set_entry_point("planner")
workflow.add_edge("planner", "architect")
workflow.add_edge("architect", "coder")
workflow.add_conditional_edges("coder", has_remaining_tasks, {"coder": "coder", "end": END})

app = workflow.compile()`;
