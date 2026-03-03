import os
import pickle
import cv2
import numpy as np
from flask import Flask, render_template, request, jsonify, session
from flask_cors import CORS
from datetime import datetime, timedelta
import face_recognition

app = Flask(__name__)
app.secret_key = 'your_secret_key_here'
CORS(app)

# Configuration
UPLOAD_FOLDER = 'uploads'
KNOWN_FACES_DIR = 'known_faces'
ENCODINGS_FILE = 'face_encodings.pkl'

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(KNOWN_FACES_DIR, exist_ok=True)

# Store known face encodings
known_face_encodings = []
known_face_names = []

def load_known_faces():
    """Load known face encodings from pickle file"""
    global known_face_encodings, known_face_names
    if os.path.exists(ENCODINGS_FILE):
        with open(ENCODINGS_FILE, 'rb') as f:
            data = pickle.load(f)
            known_face_encodings = data['encodings']
            known_face_names = data['names']

def save_known_faces():
    """Save known face encodings to pickle file"""
    data = {
        'encodings': known_face_encodings,
        'names': known_face_names
    }
    with open(ENCODINGS_FILE, 'wb') as f:
        pickle.dump(data, f)

def register_face(username, image_path):
    """Register a new face"""
    try:
        image = face_recognition.load_image_file(image_path)
        face_encodings = face_recognition.face_encodings(image)
        
        if len(face_encodings) == 0:
            return {'success': False, 'message': 'No face detected in image'}
        
        if len(face_encodings) > 1:
            return {'success': False, 'message': 'Multiple faces detected. Use image with single face'}
        
        known_face_encodings.append(face_encodings[0])
        known_face_names.append(username)
        save_known_faces()
        
        return {'success': True, 'message': f'Face registered for {username}'}
    except Exception as e:
        return {'success': False, 'message': str(e)}

def authenticate_face(image_path):
    """Authenticate user from face"""
    try:
        image = face_recognition.load_image_file(image_path)
        face_encodings = face_recognition.face_encodings(image)
        
        if len(face_encodings) == 0:
            return {'success': False, 'message': 'No face detected in image'}
        
        test_encoding = face_encodings[0]
        
        # Compare with known faces
        matches = face_recognition.compare_faces(known_face_encodings, test_encoding, tolerance=0.6)
        face_distances = face_recognition.face_distance(known_face_encodings, test_encoding)
        
        if len(face_distances) == 0:
            return {'success': False, 'message': 'No registered faces found'}
        
        best_match_index = np.argmin(face_distances)
        
        if matches[best_match_index]:
            username = known_face_names[best_match_index]
            confidence = 1 - face_distances[best_match_index]
            
            if confidence > 0.6:
                session['username'] = username
                session.permanent = True
                app.permanent_session_lifetime = timedelta(hours=24)
                return {'success': True, 'username': username, 'confidence': float(confidence)}
        
        return {'success': False, 'message': 'Face not recognized'}
    except Exception as e:
        return {'success': False, 'message': str(e)}

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/register', methods=['GET', 'POST'])
def register():
    if request.method == 'POST':
        try:
            username = request.form.get('username')
            if 'file' not in request.files:
                return jsonify({'success': False, 'message': 'No file provided'})
            
            file = request.files['file']
            if file.filename == '':
                return jsonify({'success': False, 'message': 'No file selected'})
            
            # Save uploaded file
            filename = f"{username}_{datetime.now().timestamp()}.jpg"
            filepath = os.path.join(UPLOAD_FOLDER, filename)
            file.save(filepath)
            
            # Register face
            result = register_face(username, filepath)
            
            # Clean up uploaded file
            if os.path.exists(filepath):
                os.remove(filepath)
            
            return jsonify(result)
        except Exception as e:
            return jsonify({'success': False, 'message': str(e)})
    
    return render_template('register.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        try:
            if 'file' not in request.files:
                return jsonify({'success': False, 'message': 'No file provided'})
            
            file = request.files['file']
            if file.filename == '':
                return jsonify({'success': False, 'message': 'No file selected'})
            
            # Save uploaded file
            filename = f"login_{datetime.now().timestamp()}.jpg"
            filepath = os.path.join(UPLOAD_FOLDER, filename)
            file.save(filepath)
            
            # Authenticate face
            result = authenticate_face(filepath)
            
            # Clean up uploaded file
            if os.path.exists(filepath):
                os.remove(filepath)
            
            return jsonify(result)
        except Exception as e:
            return jsonify({'success': False, 'message': str(e)})
    
    return render_template('login.html')

@app.route('/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True, 'message': 'Logged out successfully'})

@app.route('/status')
def status():
    if 'username' in session:
        return jsonify({'logged_in': True, 'username': session['username']})
    return jsonify({'logged_in': False})

@app.route('/dashboard')
def dashboard():
    if 'username' not in session:
        return redirect('/login')
    return render_template('dashboard.html', username=session['username'])

if __name__ == '__main__':
    load_known_faces()
    app.run(debug=True, port=5000)