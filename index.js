/*! swagger-ui-plugin-example-hints | MIT */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SwaggerUIExampleHints = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Everything lives inside this one function on purpose: swagger-ui-express sends plugins to the
  // browser as source text, so nothing outside of it may be used here.
  return function SwaggerUIExampleHints(system) {
    var React = system.React;
    var Im = system.Im;
    var h = React.createElement;
    var Hint = React.createContext(null);
    var AreaHint = React.createContext(undefined);

    function isMap(x) { return Im.Map.isMap(x); }
    function isList(x) { return Im.List.isList(x); }
    function first(map) { return isMap(map) ? map.valueSeq().first() : undefined; }
    function present(x) { return x !== undefined && x !== null && x !== ''; }
    function isEmpty(x) { return !present(x) || (isList(x) && x.size === 0) || (Array.isArray(x) && !x.length); }
    function pick() {
      for (var i = 0; i < arguments.length; i++) if (arguments[i] !== undefined && arguments[i] !== null) return arguments[i];
    }

    function text(value, compact) {
      if (typeof value === 'string') return value;
      var plain = value && typeof value.toJS === 'function' ? value.toJS() : value;
      return JSON.stringify(plain, null, compact ? 0 : 2);
    }

    // The first type that is not "null" (OpenAPI 3.1 allows a list of types).
    function typeOf(schema) {
      var type = isMap(schema) ? schema.get('type') : undefined;
      if (isList(type)) type = type.filter(function (t) { return t !== 'null'; }).first();
      if (type) return type;
      if (isMap(schema) && schema.has('items')) return 'array';
      if (isMap(schema) && schema.has('properties')) return 'object';
    }

    function branches(schema) {
      return ['oneOf', 'anyOf'].map(function (key) {
        var list = isMap(schema) ? schema.get(key) : undefined;
        return isList(list) ? list.first() : undefined;
      }).filter(isMap);
    }

    function schemaExample(schema) {
      if (!isMap(schema)) return undefined;
      var list = schema.get('examples'); // JSON Schema: a list of plain values
      return pick.apply(null, [schema.get('example'), isList(list) ? list.first() : undefined].concat(branches(schema).map(schemaExample)));
    }

    // The value to put into the field for an example or default: a List for arrays, text for the rest.
    function fieldValue(value, schema) {
      if (value === undefined || value === null) return undefined;
      if (typeOf(schema) !== 'array') return text(value);
      if (typeof value === 'string') {
        try { value = JSON.parse(value); } catch (e) { return undefined; }
      }
      value = Im.fromJS(value);
      return isList(value) ? value : undefined;
    }

    function isFile(schema, fn) {
      if (fn && fn.isFileUploadIntended) return fn.isFileUploadIntended(schema);
      var format = isMap(schema) ? schema.get('format') : undefined;
      return typeOf(schema) === 'file' || (typeOf(schema) === 'string' && (format === 'binary' || format === 'base64'));
    }

    function generated(schema, fn) {
      try {
        return fn.getSampleSchema
          ? fn.getSampleSchema(schema.toJS(), '', { includeWriteOnly: true })
          : fn.sampleFromSchema(schema.toJS(), { includeWriteOnly: true });
      } catch (e) { return undefined; }
    }

    // Parameters

    function schemaOf(param) {
      if (param.has('schema')) return param.get('schema');
      var media = first(param.get('content'));
      return isMap(media) ? media.get('schema') : param; // Swagger 2.0 keeps the type on the parameter
    }

    function parameterExample(param, activeKey) {
      var media = first(param.get('content'));
      var named = isMap(param.get('examples')) ? param.get('examples') : isMap(media) ? media.get('examples') : undefined;
      var active = isMap(named) ? named.get(activeKey) || named.first() : undefined;
      return pick(
        isMap(active) ? active.get('value') : undefined,
        isMap(media) ? media.get('example') : undefined,
        param.get('example'),
        param.get('x-example'),
        schemaExample(schemaOf(param))
      );
    }

    // What Swagger UI looks at to choose the first value of a field, without the examples.
    function withoutExamples(param) {
      if (!isMap(param) || param.isEmpty() || param.get('in') === 'body') return param;
      function clean(schema) {
        if (!isMap(schema)) return schema;
        schema = schema.delete('example');
        // A required dropdown is filled with its first entry. Leave it open, unless there is only one.
        if (schema.get('enum') && schema.get('enum').size > 1) schema = schema.delete('enum');
        ['oneOf', 'anyOf'].forEach(function (key) {
          if (isList(schema.get(key))) schema = schema.set(key, schema.get(key).map(clean));
        });
        return schema;
      }
      param = clean(param).delete('x-example');
      if (param.has('schema')) param = param.set('schema', clean(param.get('schema')));
      if (isMap(param.get('content'))) {
        param = param.set('content', param.get('content').map(function (media) {
          return isMap(media) ? media.delete('example').set('schema', clean(media.get('schema'))) : media;
        }));
      }
      // An empty `examples` also stops Swagger UI from making up a value for objects.
      return param.set('examples', Im.Map());
    }

    function wrapParameterRow(Original) {
      return function ParameterRowWithHints(props) {
        var param = props.param || props.rawParam;
        if (!isMap(param) || param.get('in') === 'body') return h(Original, props);

        var selectors = Object.assign({}, props.specSelectors, {
          parameterWithMetaByIdentity: function () {
            return withoutExamples(props.specSelectors.parameterWithMetaByIdentity.apply(null, arguments));
          },
        });
        var activeKey = props.oas3Selectors && props.specSelectors.isOAS3()
          ? props.oas3Selectors.activeExamplesMember.apply(null, props.pathMethod.concat('parameters', param.get('name') + '-' + param.get('in')))
          : undefined;
        var hint = {
          example: parameterExample(param, activeKey),
          // Swagger UI already prints these below the description while the form is closed.
          printed: param.get('example') !== undefined || param.get('x-example') !== undefined || param.has('examples'),
        };
        return h(Hint.Provider, { value: hint }, h(Original, Object.assign({}, props, { specSelectors: selectors })));
      };
    }

    // Form fields of a request body

    function formMedia(requestBody, contentType) {
      var content = isMap(requestBody) ? requestBody.get('content') : undefined;
      if (!isMap(content)) return undefined;
      contentType = contentType || content.keySeq().first() || '';
      if (contentType !== 'application/x-www-form-urlencoded' && contentType.indexOf('multipart/') !== 0) return undefined;
      var media = content.get(contentType);
      var properties = isMap(media) ? media.getIn(['schema', 'properties']) : undefined;
      return isMap(properties) && properties.size ? media : undefined;
    }

    function propertyDefault(schema) {
      var value = pick.apply(null, [schema.get('default')].concat(branches(schema).map(function (s) { return s.get('default'); })));
      if (value === undefined && schema.get('enum') && schema.get('enum').size === 1) value = schema.get('enum').first();
      value = fieldValue(value, schema);
      return value !== undefined ? value : typeOf(schema) === 'array' ? Im.List() : '';
    }

    function wrapRequestBody(Original) {
      return function RequestBodyWithHints(props) {
        var media = formMedia(props.requestBody, props.contentType);
        if (!media) return h(Original, props);

        var example = pick(media.get('example'), isMap(first(media.get('examples'))) ? first(media.get('examples')).get('value') : undefined, media.getIn(['schema', 'example']));
        var hint = {
          form: true,
          values: isMap(props.requestBodyValue) ? props.requestBodyValue : Im.Map(),
          example: function (name) { return isMap(example) ? example.get(name) : undefined; },
        };
        var included = props.requestBodyInclusionSetting;
        return h(Hint.Provider, { value: hint }, h(Original, Object.assign({}, props, {
          // "Send empty value" starts out ticked, which would now send every field that was left empty.
          onChangeIncludeEmpty: function (name, value) {
            props.onChangeIncludeEmpty(name, included && included.has(name) ? value : false);
          },
        })));
      };
    }

    // The field itself

    function wrapJsonSchemaForm(Original) {
      return function JsonSchemaFormWithHint(props) {
        var hint = React.useContext(Hint);
        var schema = props.schema;
        var active = !!hint && isMap(schema) && !isFile(schema, props.fn);
        var next = Object.assign({}, props);
        var untouched = false;
        var example;

        if (active) {
          example = hint.form ? pick(hint.example(props.description), schemaExample(schema)) : hint.example;
          if (example === undefined && typeOf(schema) === 'object') example = generated(schema, props.fn);
          if (hint.form) {
            var entry = hint.values.get(props.description);
            untouched = !isMap(entry) || entry.get('value') === undefined;
            if (untouched) next.value = propertyDefault(schema);
            next.dispatchInitialValue = undefined;
          }
        }

        React.useEffect(function () {
          if (untouched) props.onChange(next.value);
        });
        if (!active) return h(Original, props);

        var list = schema.get('enum');
        // Lets a required dropdown show that nothing is chosen yet.
        if (list && list.size > 1 && isEmpty(next.value)) next.required = false;

        var type = typeOf(schema);
        var value = fieldValue(example, schema);
        if (!present(value) || (isList(value) && !value.size)) return h(Original, next);

        var isText = !list && type !== 'array' && type !== 'boolean';
        var isArea = type === 'object';
        if (isText) next.description = 'e.g. ' + value;

        var compact = text(isList(value) ? value : example, true);
        var label = compact.length > 80 ? compact.slice(0, 79) + '\u2026' : compact;
        var extra = null;
        if (props.disabled) {
          if ((!isText || isArea) && !hint.printed) extra = h('div', { className: 'example-hint' }, h('i', null, 'Example'), ' : ' + compact);
        } else if (text(isEmpty(next.value) ? '' : next.value, true) !== text(value, true)) {
          extra = h('button', {
            type: 'button',
            className: 'example-hint',
            title: compact,
            'aria-label': 'Use example ' + compact + ' for ' + props.description,
            onClick: function () { props.onChange(value); },
            style: {
              display: 'block', maxWidth: '100%', margin: 0, padding: '4px 0', border: 0, background: 'none', color: 'inherit',
              font: 'inherit', fontSize: 12, textAlign: 'left', textDecoration: 'underline', cursor: 'pointer', overflowWrap: 'anywhere',
            },
          }, isText && isEmpty(next.value) ? 'Use example' : 'Use example: ' + label);
        }
        if (isArea) return h(AreaHint.Provider, { value: next.description }, h(Original, next), extra);
        return h('div', { style: isText ? { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 } : undefined }, h(Original, next), extra);
      };
    }

    // Swagger UI edits objects in a TextArea, but does not pass a placeholder to it.
    function wrapTextArea(Original) {
      return function TextAreaWithHint(props) {
        var placeholder = React.useContext(AreaHint);
        return h(Original, placeholder ? Object.assign({ placeholder: placeholder }, props) : props);
      };
    }

    // "Reset" and "has the user edited the body?" compare with the examples. Compare with the defaults instead.
    function formDefaults(sys, path, method) {
      if (!sys.specSelectors.isOAS3()) return undefined;
      var body = sys.specSelectors.specResolvedSubtree(['paths', path, method, 'requestBody']);
      var media = formMedia(body, sys.oas3Selectors.requestContentType(path, method));
      if (!media) return undefined;
      return media.getIn(['schema', 'properties'])
        .filter(function (schema) { return isMap(schema) && !schema.get('readOnly') && !isFile(schema, sys.fn); })
        .map(propertyDefault);
    }

    function selectDefaultRequestBodyValue(original, sys) {
      return function (state, path, method) {
        var defaults = formDefaults(sys, path, method);
        return defaults ? JSON.stringify(defaults.toJS()) : original(path, method);
      };
    }

    function hasUserEditedBody(original, sys) {
      return function (state, path, method) {
        var defaults = formDefaults(sys, path, method);
        var current = sys.oas3Selectors.requestBodyValue(path, method);
        if (!defaults || !isMap(current)) return original(path, method);
        return current.some(function (entry, name) {
          var value = isMap(entry) ? entry.get('value') : entry;
          var initial = defaults.get(name);
          if (isEmpty(value) || isEmpty(initial)) return isEmpty(value) !== isEmpty(initial);
          return text(value) !== text(initial);
        });
      };
    }

    return {
      wrapComponents: {
        parameterRow: wrapParameterRow,
        RequestBody: wrapRequestBody,
        JsonSchemaForm: wrapJsonSchemaForm,
        TextArea: wrapTextArea,
      },
      statePlugins: {
        oas3: {
          wrapSelectors: {
            selectDefaultRequestBodyValue: selectDefaultRequestBodyValue,
            hasUserEditedBody: hasUserEditedBody,
          },
        },
      },
    };
  };
});
