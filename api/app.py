import json
import random
from pathlib import Path
from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)   

# Resolve base data directory
DATA_DIR = Path(__file__).resolve().parent.parent / "data"

def load_questions_for_dept(dept):
    """Loads questions from the data directory based on department ID."""
    if not dept: 
        dept = "cs"
    
    filename = f"{dept}.json"
    filepath = DATA_DIR / filename
    
    if not filepath.exists():
        # Fallback to default questions
        filepath = DATA_DIR / "cs.json"
        
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"Error loading {filepath}: {e}")
        return []

@app.route('/questions', methods=['GET'])
def get_questions():
    """Returns 10 random questions for a given department."""
    dept = request.args.get('dept', 'cs')
    questions = load_questions_for_dept(dept)

    if not questions:
        return jsonify([])

    # Select up to 10 random questions
    k = min(len(questions), 10)
    selected = random.sample(questions, k)

    # Strip answers before sending to frontend
    output = []
    for q in selected:
        q_copy = q.copy()
        q_copy.pop("answer", None)
        output.append(q_copy)

    return jsonify(output)

@app.route('/submit_answer', methods=['POST'])
def submit_answer_api():
    """Verifies an answer against the source data."""
    data = request.get_json()
    if not data:
        return jsonify({"success": False, "error": "No data provided"}), 400

    dept = data.get('dept', 'cs')
    question_id = data.get('question_id')
    selected_answer = data.get('selected')

    questions = load_questions_for_dept(dept)
    
    # Find the question and verify
    is_correct = False
    for q in questions:
        if q.get('id') == question_id:
            if q.get('answer') == selected_answer:
                is_correct = True
            break

    return jsonify({"correct": is_correct})

@app.route('/final_score', methods=['POST'])
def final_score():
    """Calculates the percentage score."""
    data = request.get_json()
    correct = data.get("correct", 0)
    total = data.get("total", 1) # Avoid division by zero

    percentage = round((correct / total) * 100, 2)

    return jsonify({
        "correct": correct,
        "total": total,
        "percentage": percentage
    })

if __name__ == "__main__":
    print(f"SkillFi Assessment Server starting on http://127.0.0.1:5000")
    print(f"Data directory: {DATA_DIR}")
    app.run(host='127.0.0.1', port=5000, debug=True)