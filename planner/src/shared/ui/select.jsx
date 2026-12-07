import Icon from "./icons";

export default function Select({ fieldRef, children, ...props }) {
  return <span className="select-wrap">
    <select ref={fieldRef} {...props}>{children}</select>
    <Icon name="chevron" size={17}/>
  </span>;
}
