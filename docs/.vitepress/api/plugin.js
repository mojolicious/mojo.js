import {Converter, ReflectionKind} from 'typedoc';

/**
 * Hide class members starting with an underscore, they are internal by convention.
 */
export function load(app) {
  app.converter.on(Converter.EVENT_RESOLVE_BEGIN, ({project}) => {
    for (const member of project.getReflectionsByKind(ReflectionKind.ClassMember)) {
      if (member.name.startsWith('_')) project.removeReflection(member);
    }
  });
}
