import sys
import json

# This is the list that will store the state at each step
trace = []

def trace_function(frame, event, arg):
    """
    This function is called by sys.settrace for each line of code.
    It captures the state (variables, call stack) and appends it to our trace.
    """
    
    # We only care about 'line' events (a new line of code is being executed)
    if event == 'line':
        # Get the current line number
        lineno = frame.f_lineno
        
        # Get local variables
        # We need to be careful to only serialize JSON-safe data
        local_vars = {}
        for key, val in frame.f_locals.items():
            # Ignore modules, functions, and other non-serializable objects
            if not key.startswith("__") and not callable(val) and not isinstance(val, (type(sys))):
                try:
                    # Attempt to serialize to catch any other tricky types
                    json.dumps(val)
                    local_vars[key] = val
                except TypeError:
                    local_vars[key] = str(val) # Fallback to string representation

        # Get call stack (just the function name)
        func_name = frame.f_code.co_name

        # Create the trace step object
        step_data = {
            'line': lineno,
            'function': func_name,
            'variables': local_vars,
            'call_stack': [func_name] # Simplified stack for this example
        }
        
        trace.append(step_data)

    return trace_function

def run_user_code(user_code):
    """
    Main function to execute the user's code with the tracer.
    """
    try:
        # Create a dictionary to hold the globals/locals for the exec
        exec_globals = {}
        
        # Set the tracer
        sys.settrace(trace_function)
        
        # Execute the user's code
        # We wrap the user's code in a main function to capture 'call' and 'return'
        exec(user_code, exec_globals)
        
    except Exception as e:
        # If the user's code has an error, add it to the trace
        # Get the line number where the error occurred
        tb = sys.exc_info()[-1]
        lineno = tb.tb_lineno if tb else frame.f_lineno

        step_data = {
            'line': lineno,
            'function': 'error',
            'variables': {},
            'call_stack': [],
            'error': str(e)
        }
        trace.append(step_data)
    finally:
        # Stop the tracer
        sys.settrace(None)
    
    # Return the full trace as a JSON string
    return json.dumps(trace)

# This is what Pyodide will call
# The 'user_code' variable will be injected by our React component
run_user_code(user_code)